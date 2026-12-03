import { createHmac, timingSafeEqual } from 'crypto';
import {
	NodeConnectionTypes,
	type IDataObject,
	type IHookFunctions,
	type INodeType,
	type INodeTypeDescription,
	type IWebhookFunctions,
	type IWebhookResponseData,
} from 'n8n-workflow';
import { broadcastRequest } from '../Broadcast/GenericFunctions';

// A delivery older than this is refused, so a captured call cannot be replayed later.
const MAX_AGE_SECONDS = 5 * 60;

/** Checks `Broadcast-Signature: t=<seconds>,v1=<hex HMAC-SHA256 of "t.body">`. */
export function validSignature(
	secret: string,
	header: string,
	rawBody: string,
	nowSeconds: number,
): boolean {
	const parts = Object.fromEntries(
		header.split(',').map((p) => {
			const at = p.indexOf('=');
			return [p.slice(0, at).trim(), p.slice(at + 1).trim()];
		}),
	);
	const t = Number(parts.t);
	if (!Number.isFinite(t) || Math.abs(nowSeconds - t) > MAX_AGE_SECONDS || !parts.v1) return false;
	const expected = createHmac('sha256', secret).update(`${t}.${rawBody}`).digest();
	const given = Buffer.from(String(parts.v1), 'hex');
	return given.length === expected.length && timingSafeEqual(given, expected);
}

export class BroadcastTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Broadcast Trigger',
		name: 'broadcastTrigger',
		icon: { light: 'file:broadcast.svg', dark: 'file:broadcast.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description:
			'Starts the workflow when a Broadcast post is published, fails or waits for approval',
		defaults: { name: 'Broadcast Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'broadcastApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				options: [
					{
						name: 'Post Failed',
						value: 'post.failed',
						description: 'Every network or some of them failed',
					},
					{
						name: 'Post Published',
						value: 'post.published',
						description: 'Every network of the post published it',
					},
					{
						name: 'Post Waiting for Approval',
						value: 'post.review',
						description:
							'Created by the API, an assistant or an RSS feed, waiting for your approval',
					},
				],
				default: ['post.published'],
			},
			{
				displayName:
					'Broadcast only calls public https addresses: the workflow must run on an n8n reachable from the internet (n8n Cloud, or a server with a domain).',
				name: 'notice',
				type: 'notice',
				default: '',
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const data = this.getWorkflowStaticData('node');
				if (!data.webhookId) return false;
				const { webhooks } = await broadcastRequest.call(this, 'GET', '/webhooks');
				const found = ((webhooks as IDataObject[]) ?? []).some((w) => w.id === data.webhookId);
				if (!found) {
					delete data.webhookId;
					delete data.secret;
				}
				return found;
			},
			async create(this: IHookFunctions): Promise<boolean> {
				const url = this.getNodeWebhookUrl('default');
				const events = this.getNodeParameter('events') as string[];
				const { webhook } = await broadcastRequest.call(this, 'POST', '/webhooks', { url, events });
				const created = webhook as IDataObject;
				const data = this.getWorkflowStaticData('node');
				data.webhookId = created.id;
				data.secret = created.secret;
				return true;
			},
			async delete(this: IHookFunctions): Promise<boolean> {
				const data = this.getWorkflowStaticData('node');
				if (data.webhookId) {
					// Removed in Broadcast already (Mon compte > Intégrations): nothing left to delete there.
					const { webhooks } = await broadcastRequest.call(this, 'GET', '/webhooks');
					if (((webhooks as IDataObject[]) ?? []).some((w) => w.id === data.webhookId)) {
						await broadcastRequest.call(
							this,
							'DELETE',
							`/webhooks/${encodeURIComponent(String(data.webhookId))}`,
						);
					}
				}
				delete data.webhookId;
				delete data.secret;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const req = this.getRequestObject();
		const res = this.getResponseObject();
		const secret = this.getWorkflowStaticData('node').secret as string | undefined;
		const header = String(req.headers['broadcast-signature'] ?? '');
		const raw = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body);
		if (!secret || !validSignature(secret, header, raw, Math.floor(Date.now() / 1000))) {
			res.status(401).json({ error: 'invalid signature' });
			return { noWebhookResponse: true };
		}
		const body = this.getBodyData();
		// The "Test" button of Broadcast sends a ping: answered, but it does not start the workflow.
		if (body.event === 'ping') return { webhookResponse: 'pong' };
		return { workflowData: [this.helpers.returnJsonArray(body)] };
	}
}

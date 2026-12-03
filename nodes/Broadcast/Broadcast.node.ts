import {
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type ILoadOptionsFunctions,
	type INodeExecutionData,
	type INodePropertyOptions,
	type INodeType,
	type INodeTypeDescription,
} from 'n8n-workflow';
import { broadcastRequest, splitList } from './GenericFunctions';

const POST_STATUSES = [
	{ name: 'Draft', value: 'draft' },
	{ name: 'Failed', value: 'failed' },
	{
		name: 'Partial',
		value: 'partial',
		description: 'Published on some networks, failed on others',
	},
	{ name: 'Published', value: 'published' },
	{ name: 'Publishing', value: 'publishing' },
	{ name: 'Review', value: 'review', description: 'Waiting for your approval in Broadcast' },
	{ name: 'Scheduled', value: 'scheduled' },
];

export class Broadcast implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Broadcast',
		name: 'broadcast',
		icon: { light: 'file:broadcast.svg', dark: 'file:broadcast.svg' },
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Schedule social posts with Broadcast: Bluesky, X, LinkedIn, Facebook, Instagram, Threads, YouTube, Mastodon, TikTok',
		defaults: { name: 'Broadcast' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'broadcastApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Account', value: 'account' },
					{ name: 'Media', value: 'media' },
					{ name: 'Post', value: 'post' },
					{ name: 'Stat', value: 'stats' },
				],
				default: 'post',
			},

			// ----- Account
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['account'] } },
				options: [
					{
						name: 'Get Many',
						value: 'getAll',
						action: 'Get many accounts',
						description: 'List the social accounts connected to Broadcast',
					},
				],
				default: 'getAll',
			},

			// ----- Media
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['media'] } },
				options: [
					{
						name: 'Upload',
						value: 'upload',
						action: 'Upload an image or a video',
						description: 'Store an image or a video and get the key to use in a post',
					},
				],
				default: 'upload',
			},
			{
				displayName: 'Source',
				name: 'source',
				type: 'options',
				displayOptions: { show: { resource: ['media'], operation: ['upload'] } },
				options: [
					{ name: 'Binary File', value: 'binary' },
					{ name: 'Public URL', value: 'url' },
				],
				default: 'binary',
			},
			{
				displayName: 'Input Binary Field',
				name: 'binaryPropertyName',
				type: 'string',
				default: 'data',
				required: true,
				displayOptions: {
					show: { resource: ['media'], operation: ['upload'], source: ['binary'] },
				},
				hint: 'The name of the input binary field containing the file',
			},
			{
				displayName: 'URL',
				name: 'url',
				type: 'string',
				default: '',
				required: true,
				placeholder: 'https://example.com/photo.jpg',
				displayOptions: { show: { resource: ['media'], operation: ['upload'], source: ['url'] } },
			},
			{
				displayName: 'Alt Text',
				name: 'alt',
				type: 'string',
				default: '',
				description: 'Describes the image for people who cannot see it',
				displayOptions: { show: { resource: ['media'], operation: ['upload'] } },
			},

			// ----- Post
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['post'] } },
				options: [
					{
						name: 'Approve',
						value: 'approve',
						action: 'Approve a post',
						description:
							'Schedule a post waiting for approval (the key needs "Schedule without approval")',
					},
					{
						name: 'Create',
						value: 'create',
						action: 'Create a post',
						description: 'Write a post for one or more accounts',
					},
					{ name: 'Delete', value: 'delete', action: 'Delete a post' },
					{ name: 'Get', value: 'get', action: 'Get a post' },
					{
						name: 'Get Many',
						value: 'getAll',
						action: 'Get many posts',
						description: 'Read the schedule',
					},
				],
				default: 'create',
			},
			{
				displayName: 'Post ID',
				name: 'postId',
				type: 'string',
				default: '',
				required: true,
				displayOptions: { show: { resource: ['post'], operation: ['approve', 'delete', 'get'] } },
			},
			{
				displayName: 'Account Names or IDs',
				name: 'accounts',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getAccounts' },
				default: [],
				required: true,
				description:
					'Accounts the post goes to. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
				displayOptions: { show: { resource: ['post'], operation: ['create'] } },
			},
			{
				displayName: 'Text',
				name: 'body',
				type: 'string',
				typeOptions: { rows: 5 },
				default: '',
				required: true,
				displayOptions: { show: { resource: ['post'], operation: ['create'] } },
			},
			{
				displayName: 'When',
				name: 'when',
				type: 'options',
				displayOptions: { show: { resource: ['post'], operation: ['create'] } },
				options: [
					{ name: 'At a Date', value: 'date' },
					{ name: 'Now', value: 'now' },
					{ name: 'No Date (Draft)', value: 'draft' },
				],
				default: 'date',
			},
			{
				displayName: 'Date',
				name: 'scheduledAt',
				type: 'dateTime',
				default: '',
				required: true,
				displayOptions: { show: { resource: ['post'], operation: ['create'], when: ['date'] } },
			},
			{
				displayName: 'Publish Without Approval',
				name: 'skipApproval',
				type: 'boolean',
				default: false,
				description:
					'Whether the post goes out on its own. Off: it waits for your approval in Broadcast. On: the API key needs "Schedule without approval".',
				displayOptions: {
					show: { resource: ['post'], operation: ['create'], when: ['date', 'now'] },
				},
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['post'], operation: ['create'] } },
				options: [
					{
						displayName: 'Extra JSON',
						name: 'extra',
						type: 'json',
						default: '{}',
						description:
							'Any other field of POST /api/v1/posts (overrides, replies, mediaOverrides, tiktok…), merged into the request',
					},
					{
						displayName: 'Hashtags',
						name: 'hashtags',
						type: 'string',
						default: '',
						placeholder: 'launch, indiedev',
						description: 'Comma-separated, with or without #',
					},
					{
						displayName: 'Idempotency Key',
						name: 'idempotencyKey',
						type: 'string',
						default: '',
						description:
							'A retry with the same key returns the post already created instead of a duplicate',
					},
					{
						displayName: 'Link',
						name: 'link',
						type: 'string',
						default: '',
						placeholder: 'https://example.com/article',
					},
					{
						displayName: 'Media Keys',
						name: 'media',
						type: 'string',
						default: '',
						description: 'Comma-separated keys returned by Media > Upload',
					},
					{
						displayName: 'Repeat',
						name: 'repeat',
						type: 'options',
						options: [
							{ name: 'Every Day', value: 'day' },
							{ name: 'Every Week', value: 'week' },
							{ name: 'Every Month', value: 'month' },
						],
						default: 'week',
					},
				],
			},
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				displayOptions: { show: { resource: ['post'], operation: ['getAll'] } },
				options: [
					{ displayName: 'From', name: 'from', type: 'dateTime', default: '' },
					{
						displayName: 'Limit',
						name: 'limit',
						type: 'number',
						typeOptions: { minValue: 1, maxValue: 200 },
						default: 50,
						description: 'Max number of results to return',
					},
					{
						displayName: 'Status',
						name: 'status',
						type: 'options',
						options: POST_STATUSES,
						default: 'review',
					},
					{ displayName: 'To', name: 'to', type: 'dateTime', default: '' },
				],
			},

			// ----- Stats
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['stats'] } },
				options: [
					{
						name: 'Get',
						value: 'get',
						action: 'Get stats',
						description: 'Likes, comments, shares, followers and best posts over a period',
					},
				],
				default: 'get',
			},
			{
				displayName: 'Filters',
				name: 'statsFilters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				displayOptions: { show: { resource: ['stats'] } },
				options: [
					{ displayName: 'From', name: 'from', type: 'dateTime', default: '' },
					{ displayName: 'To', name: 'to', type: 'dateTime', default: '' },
					{
						displayName: 'Best Posts',
						name: 'top',
						type: 'number',
						typeOptions: { minValue: 0, maxValue: 50 },
						default: 5,
					},
				],
			},
		],
	};

	methods = {
		loadOptions: {
			async getAccounts(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const { accounts } = await broadcastRequest.call(this, 'GET', '/accounts');
				return ((accounts as IDataObject[]) ?? []).map((a) => {
					const project = a.project as IDataObject | undefined;
					return {
						name: `${a.platform} · ${a.handle}${project ? ` (${project.name})` : ''}`,
						value: a.id as string,
					};
				});
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const out: INodeExecutionData[] = [];
		const resource = this.getNodeParameter('resource', 0) as string;
		const operation = this.getNodeParameter('operation', 0) as string;

		for (let i = 0; i < items.length; i++) {
			try {
				const result = await run.call(this, resource, operation, i);
				const list = Array.isArray(result) ? result : [result];
				for (const json of list) out.push({ json, pairedItem: { item: i } });
			} catch (error) {
				if (this.continueOnFail()) {
					out.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}
		return [out];
	}
}

const isoDate = (value: unknown) => (value ? new Date(String(value)).toISOString() : undefined);

async function run(
	this: IExecuteFunctions,
	resource: string,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[]> {
	if (resource === 'account') {
		const { accounts } = await broadcastRequest.call(this, 'GET', '/accounts');
		return accounts as IDataObject[];
	}

	if (resource === 'media') {
		const alt = (this.getNodeParameter('alt', i) as string) || undefined;
		if (this.getNodeParameter('source', i) === 'url') {
			const url = this.getNodeParameter('url', i) as string;
			const { media } = await broadcastRequest.call(this, 'POST', '/media', { url, alt });
			return media as IDataObject;
		}
		const field = this.getNodeParameter('binaryPropertyName', i) as string;
		const binary = this.helpers.assertBinaryData(i, field);
		const buffer = await this.helpers.getBinaryDataBuffer(i, field);
		const form = new FormData();
		form.append(
			'file',
			new Blob([new Uint8Array(buffer)], { type: binary.mimeType }),
			binary.fileName ?? 'file',
		);
		if (alt) form.append('alt', alt);
		const { media } = await broadcastRequest.call(this, 'POST', '/media', form);
		return media as IDataObject;
	}

	if (resource === 'stats') {
		const f = this.getNodeParameter('statsFilters', i) as IDataObject;
		return broadcastRequest.call(this, 'GET', '/stats', undefined, {
			from: isoDate(f.from),
			to: isoDate(f.to),
			top: f.top,
		});
	}

	// Post
	if (operation === 'get' || operation === 'delete' || operation === 'approve') {
		const id = encodeURIComponent(this.getNodeParameter('postId', i) as string);
		if (operation === 'delete') return broadcastRequest.call(this, 'DELETE', `/posts/${id}`);
		const { post } =
			operation === 'get'
				? await broadcastRequest.call(this, 'GET', `/posts/${id}`)
				: await broadcastRequest.call(this, 'PATCH', `/posts/${id}`, { status: 'scheduled' });
		return post as IDataObject;
	}

	if (operation === 'getAll') {
		const f = this.getNodeParameter('filters', i) as IDataObject;
		const { posts } = await broadcastRequest.call(this, 'GET', '/posts', undefined, {
			from: isoDate(f.from),
			to: isoDate(f.to),
			status: f.status,
			limit: f.limit,
		});
		return posts as IDataObject[];
	}

	// create
	const when = this.getNodeParameter('when', i) as string;
	const extra = this.getNodeParameter('additionalFields', i) as IDataObject;
	const body: IDataObject = {
		accounts: this.getNodeParameter('accounts', i) as string[],
		body: this.getNodeParameter('body', i) as string,
	};
	if (when === 'draft') body.status = 'draft';
	else {
		body.scheduledAt = when === 'now' ? 'now' : isoDate(this.getNodeParameter('scheduledAt', i));
		body.status = this.getNodeParameter('skipApproval', i) ? 'scheduled' : 'review';
	}
	if (extra.link) body.link = extra.link;
	if (extra.hashtags) body.hashtags = splitList(extra.hashtags);
	if (extra.media) body.media = splitList(extra.media).map((key) => ({ key }));
	if (extra.repeat) body.repeat = extra.repeat;
	if (extra.idempotencyKey) body.idempotencyKey = extra.idempotencyKey;
	if (extra.extra) {
		const parsed: unknown =
			typeof extra.extra === 'string' ? JSON.parse(extra.extra || '{}') : extra.extra;
		if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
			throw new NodeOperationError(this.getNode(), 'Extra JSON must be an object', {
				itemIndex: i,
			});
		}
		Object.assign(body, parsed);
	}
	const { post, warnings } = await broadcastRequest.call(this, 'POST', '/posts', body);
	return { ...(post as IDataObject), warnings };
}

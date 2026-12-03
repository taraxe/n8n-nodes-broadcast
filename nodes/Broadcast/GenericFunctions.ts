import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

type Context = IExecuteFunctions | ILoadOptionsFunctions | IHookFunctions;

export async function broadcastRequest(
	this: Context,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject | FormData,
	qs?: IDataObject,
): Promise<IDataObject> {
	const credentials = await this.getCredentials('broadcastApi');
	const baseUrl = String(credentials.baseUrl || 'https://broadcastsocial.app').replace(/\/$/, '');
	const options: IHttpRequestOptions = {
		method,
		url: `${baseUrl}/api/v1${path}`,
		json: true,
		qs,
	};
	if (body !== undefined) options.body = body;
	try {
		return (await this.helpers.httpRequestWithAuthentication.call(
			this,
			'broadcastApi',
			options,
		)) as IDataObject;
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject);
	}
}

/** "a, b ,c" -> ["a", "b", "c"] */
export function splitList(value: unknown): string[] {
	return String(value ?? '')
		.split(',')
		.map((v) => v.trim())
		.filter((v) => v !== '');
}

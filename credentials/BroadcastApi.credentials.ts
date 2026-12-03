import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class BroadcastApi implements ICredentialType {
	name = 'broadcastApi';

	displayName = 'Broadcast API';

	icon: Icon = { light: 'file:../icons/broadcast.svg', dark: 'file:../icons/broadcast.svg' };

	documentationUrl = 'https://github.com/taraxe/n8n-nodes-broadcast?tab=readme-ov-file#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'bc_...',
			description:
				'Create a key in Broadcast, under My account > Integrations. Tick "Schedule without approval" only if this workflow must publish without your approval.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://broadcastsocial.app',
			description: 'Leave the default unless you were given another Broadcast address',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(/\\/$/, "")}}/api/v1',
			url: '/accounts',
		},
	};
}

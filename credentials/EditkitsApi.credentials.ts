import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class EditkitsApi implements ICredentialType {
	name = 'editkitsApi';

	displayName = 'EditKits API';

	icon = {
		light: 'file:editkits.credentials.svg',
		dark: 'file:editkits.credentials.dark.svg',
	} as const;

	documentationUrl = 'https://github.com/MizakLabs/n8n-nodes-editkits#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API ID',
			name: 'apiId',
			type: 'string',
			default: '',
			placeholder: '123e4567-e89b-12d3-a456-426614174000',
			description:
				'Your EditKits API ID (UUID). Find it in app.editkits.com under Account. API access requires a paid plan.',
		},
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			description: 'Your EditKits API key. Find it in app.editkits.com under Account.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://api.editkits.com',
			description:
				'The EditKits API base URL. Change only for testing against a non-production gateway.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'X-API-ID': '={{$credentials.apiId}}',
				'X-API-KEY': '={{$credentials.apiKey}}',
			},
		},
	};

	// A presigned upload request is the cheapest authenticated call: it returns
	// 200 when both headers are valid and 401/403 otherwise.
	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/api/v1/b/file/upload',
			method: 'POST',
			body: {
				file_name: 'n8n-credential-test.txt',
				content_length: 1,
			},
			json: true,
		},
	};
}

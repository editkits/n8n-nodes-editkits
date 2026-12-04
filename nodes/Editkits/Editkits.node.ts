import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError, sleep } from 'n8n-workflow';

const DEFAULT_BASE_URL = 'https://api.editkits.com';

/**
 * Uploads raw bytes to a presigned storage URL. Deliberately bypasses the
 * authenticated helper: presigned URLs are signed for exactly these bytes and
 * reject any extra headers, including the API credentials.
 */
async function uploadToPresignedUrl(
	ctx: IExecuteFunctions,
	url: string,
	buffer: Buffer,
): Promise<void> {
	await ctx.helpers.httpRequest({
		method: 'PUT',
		url,
		body: buffer,
		headers: {},
	});
}

const CAPTION_PRESETS = [
	{ name: 'Slide Pill Highlight', value: 'SLIDE_PILL_HIGHLIGHT' },
	{ name: 'Word Color Bounce Highlight', value: 'WORD_COLOR_BOUNCE_HIGHLIGHT' },
	{ name: 'Word Color Simple Highlight', value: 'WORD_COLOR_SIMPLE_HIGHLIGHT' },
	{ name: 'Word Color Persist Highlight', value: 'WORD_COLOR_PERSIST_HIGHLIGHT' },
	{ name: 'Focus Pop Highlight', value: 'FOCUS_POP_HIGHLIGHT' },
	{ name: 'Triple Line Word Fade Highlight', value: 'TRIPLE_LINE_WORD_FADE_HIGHLIGHT' },
	{ name: 'Simple Fade Line', value: 'SIMPLE_FADE_LINE' },
	{ name: 'Simple Speed Line', value: 'SIMPLE_SPEED_LINE' },
	{ name: 'Simple Background Line', value: 'SIMPLE_BG_LINE' },
];

const CAPTION_FONTS = [
	{ name: 'Alfa Slab One', value: 'ALFA_SLAB_ONE' },
	{ name: 'Anton', value: 'ANTON' },
	{ name: 'Archivo Black', value: 'ARCHIVO_BLACK' },
	{ name: 'Bangers', value: 'BANGERS' },
	{ name: 'Bebas Neue', value: 'BEBAS_NEUE' },
	{ name: 'Caveat', value: 'CAVEAT' },
	{ name: 'Lilita One', value: 'LILITA_ONE' },
	{ name: 'Montserrat', value: 'MONTSERRAT' },
	{ name: 'Oswald', value: 'OSWALD' },
	{ name: 'Pacifico', value: 'PACIFICO' },
	{ name: 'Permanent Marker', value: 'PERMANENT_MARKER' },
	{ name: 'Playfair Display', value: 'PLAYFAIR_DISPLAY' },
	{ name: 'Poppins', value: 'POPPINS' },
	{ name: 'Righteous', value: 'RIGHTEOUS' },
	{ name: 'Rubik', value: 'RUBIK' },
	{ name: 'Roboto', value: 'ROBOTO' },
	{ name: 'Inter', value: 'INTER' },
	{ name: 'Lato', value: 'LATO' },
	{ name: 'Open Sans', value: 'OPEN_SANS' },
	{ name: 'Nunito', value: 'NUNITO' },
	{ name: 'Quicksand', value: 'QUICKSAND' },
	{ name: 'Raleway', value: 'RALEWAY' },
	{ name: 'Space Grotesk', value: 'SPACE_GROTESK' },
	{ name: 'Lobster', value: 'LOBSTER' },
	{ name: 'Cinzel', value: 'CINZEL' },
];

const TOOLS = [
	{ name: 'Video: Add Captions', value: 'VIDEO_CAPTION' },
	{ name: 'Video: Transcribe', value: 'TRANSCRIBE' },
	{ name: 'Video: Denoise', value: 'VIDEO_DENOISE' },
	{ name: 'Video: Trim', value: 'VIDEO_TRIM' },
	{ name: 'Video: Crop', value: 'VIDEO_CROP' },
	{ name: 'Video: Resize', value: 'VIDEO_RESIZE' },
	{ name: 'Video: Compress', value: 'VIDEO_COMPRESS' },
	{ name: 'Video: Change Speed', value: 'VIDEO_SPEED' },
	{ name: 'Video: Change FPS', value: 'VIDEO_FPS_CHANGE' },
	{ name: 'Video: Reverse', value: 'VIDEO_REVERSE' },
	{ name: 'Video: Loop', value: 'VIDEO_LOOP' },
	{ name: 'Video: Rotate', value: 'VIDEO_ROTATE' },
	{ name: 'Video: Extract Audio', value: 'VIDEO_EXTRACT_AUDIO' },
	{ name: 'Video: Convert to GIF', value: 'VIDEO_CONVERT_TO_GIF' },
	{ name: 'Video: Extract Frames', value: 'VIDEO_FRAME_EXTRACT' },
	{ name: 'Video: Overlay Image', value: 'VIDEO_OVERLAY_IMG' },
	{ name: 'Video: Overlay Video', value: 'VIDEO_OVERLAY_VID' },
	{ name: 'Video: Join', value: 'VIDEO_JOIN' },
	{ name: 'Video: Color Canvas', value: 'VIDEO_COLOR_CANVAS' },
	{ name: 'Text: Animate', value: 'TEXT_ANIMATION' },
	{ name: 'Image: Resize', value: 'IMAGE_RESIZE' },
	{ name: 'Image: Crop', value: 'IMAGE_CROP' },
	{ name: 'Image: Rotate', value: 'IMAGE_ROTATE' },
	{ name: 'Image: Compress', value: 'IMAGE_COMPRESS' },
	{ name: 'Image: Transparency', value: 'IMAGE_TRANSPARENCY' },
	{ name: 'Image: Overlay Image', value: 'IMAGE_OVERLAY_IMG' },
	{ name: 'Image: Color Canvas', value: 'IMAGE_COLOR_CANVAS' },
	{ name: 'Image: Remove Background', value: 'IMAGE_REMOVE_BACKGROUND' },
	{ name: 'Image: Upscale', value: 'IMAGE_UPSCALE' },
	{ name: 'Audio: Trim', value: 'AUDIO_TRIM' },
	{ name: 'Audio: Join', value: 'AUDIO_JOIN' },
	{ name: 'Audio: Compress', value: 'AUDIO_COMPRESS' },
	{ name: 'Audio: Denoise', value: 'AUDIO_DENOISE' },
];

const QUALITY_OPTIONS = [
	{ name: 'Low', value: 'LOW' },
	{ name: 'Medium', value: 'MEDIUM' },
	{ name: 'High', value: 'HIGH' },
	{ name: 'Best', value: 'BEST' },
];

const CREDENTIALS = [{ name: 'editkitsApi', required: true }];

export class Editkits implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'EditKits',
		name: 'editkits',
		icon: { light: 'file:editkits.svg', dark: 'file:editkits.dark.svg' },
		group: ['output'],
		version: [1],
		subtitle: '={{$parameter["resource"] + ": " + $parameter["operation"]}}',
		description:
			'Upload media, process it with AI tools (captions, denoise, transcribe, trim, resize and more) and fetch the results',
		defaults: { name: 'EditKits' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: CREDENTIALS,
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'File', value: 'file' },
					{ name: 'Job', value: 'job' },
				],
				default: 'file',
			},
			// ------------------------------ FILE ------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['file'] } },
				options: [
					{
						name: 'Upload',
						value: 'upload',
						action: 'Upload a file from binary data',
						description: 'Upload the binary data of an item and get a file ID',
					},
					{
						name: 'Get Preview URL',
						value: 'preview',
						action: 'Get a preview URL for a file',
						description: 'Get a download/preview URL for an uploaded or processed file',
					},
				],
				default: 'upload',
			},
			{
				displayName: 'Binary Property',
				name: 'binaryPropertyName',
				type: 'string',
				default: 'data',
				required: true,
				displayOptions: { show: { resource: ['file'], operation: ['upload'] } },
				description: 'Name of the binary property that contains the file to upload',
			},
			{
				displayName: 'File Name',
				name: 'fileName',
				type: 'string',
				default: '',
				placeholder: 'video.mp4',
				displayOptions: { show: { resource: ['file'], operation: ['upload'] } },
				description:
					'File name with extension. Leave empty to use the binary property file name (or upload.bin).',
			},
			{
				displayName: 'File ID',
				name: 'fileId',
				type: 'string',
				default: '={{ $json.file_id }}',
				required: true,
				displayOptions: { show: { resource: ['file'], operation: ['preview'] } },
				description: 'The ID of the file to get a preview URL for',
			},
			// ------------------------------ JOB ------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['job'] } },
				options: [
					{
						name: 'Create',
						value: 'create',
						action: 'Create a processing job',
						description: 'Run a single tool (captions, denoise, transcribe, trim, ...) on a file',
					},
					{
						name: 'Get Status',
						value: 'getStatus',
						action: 'Get the status of a job',
						description: 'Check the status of a job once',
					},
					{
						name: 'Wait for Completion',
						value: 'wait',
						action: 'Wait until a job finishes',
						description: 'Poll the job until it completes, fails or times out',
					},
				],
				default: 'create',
			},
			{
				displayName: 'Tool',
				name: 'tool',
				type: 'options',
				noDataExpression: true,
				required: true,
				displayOptions: { show: { resource: ['job'], operation: ['create'] } },
				options: TOOLS,
				default: 'VIDEO_CAPTION',
				description: 'The EditKits tool to run on the input file',
			},
			{
				displayName:
					'Dedicated fields are available for the most common tools. Any tool can also be configured through "Parameters (JSON)".',
				name: 'toolNotice',
				type: 'notice',
				default: '',
				displayOptions: { show: { resource: ['job'], operation: ['create'] } },
			},
			{
				displayName: 'Input File ID',
				name: 'fileId',
				type: 'string',
				default: '={{ $json.file_id }}',
				required: true,
				displayOptions: { show: { resource: ['job'], operation: ['create'] } },
				description: 'The ID of the uploaded file to process',
			},
			{
				displayName: 'Output Quality',
				name: 'outputQuality',
				type: 'options',
				options: QUALITY_OPTIONS,
				default: 'MEDIUM',
				displayOptions: { show: { resource: ['job'], operation: ['create'] } },
				description: 'Quality of the processed output',
			},
			{
				displayName: 'Job Name',
				name: 'jobName',
				type: 'string',
				default: '',
				placeholder: 'Caption my video',
				displayOptions: { show: { resource: ['job'], operation: ['create'] } },
				description: 'Optional label shown in the EditKits dashboard for this job',
			},
			{
				displayName: 'Pipeline Mode',
				name: 'pipelineMode',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Single Tool',
						value: 'single',
						description: 'Run one tool on the file',
					},
					{
						name: 'Multiple Tools (Pipeline)',
						value: 'multiple',
						description: 'Chain several tools in one job, each step feeding the next',
					},
				],
				default: 'single',
				displayOptions: { show: { resource: ['job'], operation: ['create'] } },
				description: 'Whether to run a single tool or chain multiple tools in one job',
			},
			// ---- tool: VIDEO_CAPTION ----
			{
				displayName: 'Autogenerate Captions',
				name: 'autogenerate',
				type: 'boolean',
				default: true,
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_CAPTION'] },
				},
				description:
					'Whether to generate captions from the audio with speech-to-text. Turn off to use your own captions file.',
			},
			{
				displayName: 'Task',
				name: 'captionTask',
				type: 'options',
				options: [
					{ name: 'Transcribe (Original Language)', value: 'transcribe' },
					{ name: 'Translate (English Captions)', value: 'translate' },
				],
				default: 'transcribe',
				displayOptions: {
					show: {
						resource: ['job'],
						operation: ['create'],
						tool: ['VIDEO_CAPTION'],
						autogenerate: [true],
					},
				},
				description: 'Whether the generated captions keep the original language or are translated to English',
			},
			{
				displayName: 'Captions File ID',
				name: 'captionsFileId',
				type: 'string',
				default: '',
				required: true,
				displayOptions: {
					show: {
						resource: ['job'],
						operation: ['create'],
						tool: ['VIDEO_CAPTION'],
						autogenerate: [false],
					},
				},
				description:
					'ID of an uploaded captions file (word-level JSON, or cue-level VTT/SRT) to burn in instead of transcribing',
			},
			{
				displayName: 'Preset',
				name: 'preset',
				type: 'options',
				options: CAPTION_PRESETS,
				default: 'FOCUS_POP_HIGHLIGHT',
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_CAPTION'] },
				},
				description: 'Caption animation preset',
			},
			{
				displayName: 'Font',
				name: 'fontFamily',
				type: 'options',
				options: CAPTION_FONTS,
				default: 'BEBAS_NEUE',
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_CAPTION'] },
				},
				description: 'Bundled caption font family',
			},
			{
				displayName: 'Font Size (%)',
				name: 'fontSizePercent',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 15 },
				default: 10,
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_CAPTION'] },
				},
				description: 'Caption font size as a percentage of the video height (1 to 15)',
			},
			{
				displayName: 'Caption Width',
				name: 'captionWidth',
				type: 'options',
				options: [
					{ name: 'Narrow (30%)', value: 'NARROW' },
					{ name: 'Normal (60%)', value: 'NORMAL' },
					{ name: 'Wide (90%)', value: 'WIDE' },
				],
				default: 'NORMAL',
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_CAPTION'] },
				},
				description: 'Maximum caption width as a percentage of the video width',
			},
			{
				displayName: 'Vertical Position (%)',
				name: 'captionPosition',
				type: 'number',
				typeOptions: { minValue: 0, maxValue: 100 },
				default: 90,
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_CAPTION'] },
				},
				description: 'Vertical position from the top of the video (0 = top, 100 = bottom)',
			},
			{
				displayName: 'Text Color',
				name: 'textColor',
				type: 'color',
				default: '#FFFFFF',
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_CAPTION'] },
				},
				description: 'Caption text color (hex)',
			},
			{
				displayName: 'Outline',
				name: 'outlineEnabled',
				type: 'boolean',
				default: true,
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_CAPTION'] },
				},
				description: 'Whether to draw an outline around the letters for readability',
			},
			{
				displayName: 'Outline Color',
				name: 'outlineColor',
				type: 'color',
				default: '#000000',
				displayOptions: {
					show: {
						resource: ['job'],
						operation: ['create'],
						tool: ['VIDEO_CAPTION'],
						outlineEnabled: [true],
					},
				},
				description: 'Caption outline color (hex)',
			},
			{
				displayName: 'Outline Width',
				name: 'outlineWidth',
				type: 'number',
				typeOptions: { minValue: 0, maxValue: 25 },
				default: 11,
				displayOptions: {
					show: {
						resource: ['job'],
						operation: ['create'],
						tool: ['VIDEO_CAPTION'],
						outlineEnabled: [true],
					},
				},
				description: 'Outline width as a percentage of the font size',
			},
			{
				displayName: 'Accent Color',
				name: 'accentColor',
				type: 'color',
				default: '#148CFC',
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_CAPTION'] },
				},
				description: 'Accent/highlight color used by the preset (hex)',
			},
			{
				displayName: 'Background Color',
				name: 'bgColor',
				type: 'color',
				default: '#000000',
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_CAPTION'] },
				},
				description: 'Background box color for presets that draw one (hex)',
			},
			{
				displayName: 'All Caps',
				name: 'allCaps',
				type: 'boolean',
				default: false,
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_CAPTION'] },
				},
				description: 'Whether to uppercase the caption text',
			},
			// ---- tool: TRANSCRIBE ----
			{
				displayName: 'Task',
				name: 'transcribeTask',
				type: 'options',
				options: [
					{ name: 'Transcribe (Original Language)', value: 'transcribe' },
					{ name: 'Translate (English)', value: 'translate' },
				],
				default: 'transcribe',
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['TRANSCRIBE'] },
				},
				description: 'Whether the transcript keeps the original language or is translated to English',
			},
			{
				displayName: 'Output Format',
				name: 'transcriptOutputFormat',
				type: 'options',
				options: [
					{ name: 'JSON (Word-Level Timestamps)', value: 'json' },
					{ name: 'SRT', value: 'srt' },
					{ name: 'VTT', value: 'vtt' },
				],
				default: 'json',
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['TRANSCRIBE'] },
				},
				description: 'Format of the transcript file',
			},
			// ---- tool: VIDEO_DENOISE ----
			{
				displayName: 'Strength',
				name: 'denoiseStrength',
				type: 'options',
				options: [
					{ name: 'Low (Light Grain)', value: 'low' },
					{ name: 'Medium (Recommended)', value: 'medium' },
					{ name: 'High (Heavy Noise)', value: 'high' },
				],
				default: 'medium',
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_DENOISE'] },
				},
				description: 'AI denoising strength',
			},
			// ---- tool: VIDEO_TRIM ----
			{
				displayName: 'Start Time (Seconds)',
				name: 'startTime',
				type: 'number',
				default: 0,
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_TRIM'] },
				},
				description: 'Start of the trimmed segment in seconds',
			},
			{
				displayName: 'End Time (Seconds)',
				name: 'endTime',
				type: 'number',
				default: 10,
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_TRIM'] },
				},
				description: 'End of the trimmed segment in seconds',
			},
			// ---- tool: VIDEO_COMPRESS ----
			{
				displayName: 'Compression Strength',
				name: 'compressionStrength',
				type: 'options',
				options: [
					{ name: 'Low', value: 'LOW' },
					{ name: 'Medium', value: 'MEDIUM' },
					{ name: 'High', value: 'HIGH' },
				],
				default: 'MEDIUM',
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_COMPRESS'] },
				},
				description: 'How aggressively to compress the video',
			},
			{
				displayName: 'Target Size (%)',
				name: 'targetPercentage',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 100 },
				default: '',
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_COMPRESS'] },
				},
				description:
					'Optional target output size as a percentage of the original file size. Leave empty to use the strength preset.',
			},
			// ---- tool: VIDEO_RESIZE ----
			{
				displayName: 'Width (Pixels)',
				name: 'outputWidth',
				type: 'number',
				default: 1920,
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_RESIZE'] },
				},
				description: 'Output width in pixels',
			},
			{
				displayName: 'Height (Pixels)',
				name: 'outputHeight',
				type: 'number',
				default: 1080,
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_RESIZE'] },
				},
				description: 'Output height in pixels',
			},
			{
				displayName: 'Stretch Strategy',
				name: 'stretchStrategy',
				type: 'options',
				options: [
					{ name: 'Fit (Letterbox)', value: 'fit' },
					{ name: 'Fill (Crop)', value: 'fill' },
				],
				default: 'fit',
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_RESIZE'] },
				},
				description: 'How to handle aspect ratio differences',
			},
			{
				displayName: 'Background Color',
				name: 'resizeBgColor',
				type: 'color',
				default: '#000000',
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_RESIZE'] },
				},
				description: 'Background color used when fitting (hex)',
			},
			// ---- tool: VIDEO_SPEED ----
			{
				displayName: 'Speed',
				name: 'speed',
				type: 'number',
				typeOptions: { minValue: 0.5, maxValue: 10 },
				default: 2,
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_SPEED'] },
				},
				description: 'Speed multiplier (0.5 = half speed, 2 = double speed)',
			},
			// ---- tool: VIDEO_FPS_CHANGE ----
			{
				displayName: 'Target FPS',
				name: 'fps',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 120 },
				default: 30,
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], tool: ['VIDEO_FPS_CHANGE'] },
				},
				description:
					'Target frame rate. Must differ from the source; values above it use AI frame interpolation.',
			},
			// ---- tool: VIDEO_CONVERT_TO_GIF ----
			{
				displayName: 'Start Time (Seconds)',
				name: 'gifStartTime',
				type: 'number',
				default: 0,
				displayOptions: {
					show: {
						resource: ['job'],
						operation: ['create'],
						tool: ['VIDEO_CONVERT_TO_GIF'],
					},
				},
				description: 'Start of the GIF segment in seconds',
			},
			{
				displayName: 'End Time (Seconds)',
				name: 'gifEndTime',
				type: 'number',
				default: 5,
				displayOptions: {
					show: {
						resource: ['job'],
						operation: ['create'],
						tool: ['VIDEO_CONVERT_TO_GIF'],
					},
				},
				description: 'End of the GIF segment in seconds',
			},
			{
				displayName: 'GIF FPS',
				name: 'gifFps',
				type: 'number',
				typeOptions: { minValue: 5, maxValue: 30 },
				default: 24,
				displayOptions: {
					show: {
						resource: ['job'],
						operation: ['create'],
						tool: ['VIDEO_CONVERT_TO_GIF'],
					},
				},
				description: 'Frames per second of the GIF',
			},
			{
				displayName: 'GIF Width (Pixels)',
				name: 'gifWidth',
				type: 'number',
				default: 480,
				displayOptions: {
					show: {
						resource: ['job'],
						operation: ['create'],
						tool: ['VIDEO_CONVERT_TO_GIF'],
					},
				},
				description: 'Output GIF width in pixels',
			},
			{
				displayName: 'GIF Height (Pixels)',
				name: 'gifHeight',
				type: 'number',
				default: 270,
				displayOptions: {
					show: {
						resource: ['job'],
						operation: ['create'],
						tool: ['VIDEO_CONVERT_TO_GIF'],
					},
				},
				description: 'Output GIF height in pixels',
			},
			// ---- any tool: raw JSON ----
			// eslint-disable-next-line @n8n/community-nodes/open-ended-node-fields
			{
				displayName: 'Parameters (JSON)',
				name: 'toolParameters',
				type: 'json',
				default: '{}',
				displayOptions: { show: { resource: ['job'], operation: ['create'] } },
				description:
					'Extra tool parameters as JSON, merged over the fields above. Use this for tools without dedicated fields (for example {"input": "..."} overrides are allowed).',
			},
			{
				displayName:
					'The fields above configure the first step. Add the remaining steps below. Each step input is chained automatically from the previous step.',
				name: 'pipelineNotice',
				type: 'notice',
				default: '',
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], pipelineMode: ['multiple'] },
				},
			},
			{
				displayName: 'Additional Steps',
				name: 'steps',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true },
				placeholder: 'Add Step',
				default: {},
				displayOptions: {
					show: { resource: ['job'], operation: ['create'], pipelineMode: ['multiple'] },
				},
				description: 'Steps that run after the first one, in order',
				options: [
					{
						name: 'step',
						displayName: 'Step',
						values: [
							{
								displayName: 'Tool',
								name: 'tool',
								type: 'options',
								noDataExpression: true,
								required: true,
								options: TOOLS,
								default: 'VIDEO_COMPRESS',
								description: 'The EditKits tool to run in this step',
							},
							{
								displayName: 'Input (File ID or Step Index)',
								name: 'inputOverride',
								type: 'string',
								default: '',
								placeholder: 'Leave empty to use the previous step output',
								description:
									'Optional. Leave empty to chain from the previous step. Use a file ID, or a 0-based step index, to take input from somewhere else.',
							},
							{
								displayName: 'Parameters (JSON)',
								name: 'parameters',
								type: 'json',
								default: '{}',
								description: 'Tool parameters as JSON, merged over the auto-filled input',
							},
						],
					},
				],
			},
			// ---- job status ----
			{
				displayName: 'Job ID',
				name: 'jobId',
				type: 'string',
				default: '={{ $json.job_id }}',
				required: true,
				displayOptions: { show: { resource: ['job'], operation: ['getStatus', 'wait'] } },
				description: 'The ID of the job',
			},
			{
				displayName: 'Poll Interval (Seconds)',
				name: 'pollIntervalSeconds',
				type: 'number',
				typeOptions: { minValue: 2, maxValue: 60 },
				default: 10,
				displayOptions: { show: { resource: ['job'], operation: ['wait'] } },
				description: 'How often to check the job status',
			},
			{
				displayName: 'Max Wait (Minutes)',
				name: 'maxWaitMinutes',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 240 },
				default: 15,
				displayOptions: { show: { resource: ['job'], operation: ['wait'] } },
				description: 'Give up if the job is still running after this many minutes',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		const credentials = await this.getCredentials('editkitsApi');
		const baseUrl = ((credentials.baseUrl as string) || DEFAULT_BASE_URL).replace(/\/+$/, '');

		const apiRequest = async (options: IHttpRequestOptions): Promise<IDataObject> =>
			(await this.helpers.httpRequestWithAuthentication.call(this, 'editkitsApi', {
				baseURL: baseUrl,
				json: true,
				...options,
			})) as IDataObject;

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const resource = this.getNodeParameter('resource', itemIndex) as string;
				const operation = this.getNodeParameter('operation', itemIndex) as string;

				if (resource === 'file' && operation === 'upload') {
					const binaryPropertyName = this.getNodeParameter(
						'binaryPropertyName',
						itemIndex,
					) as string;
					const binary = items[itemIndex].binary?.[binaryPropertyName];
					if (!binary) {
						throw new NodeOperationError(
							this.getNode(),
							`No binary data found in property "${binaryPropertyName}"`,
							{ itemIndex },
						);
					}
					const buffer = await this.helpers.getBinaryDataBuffer(itemIndex, binaryPropertyName);
					const fileName =
						(this.getNodeParameter('fileName', itemIndex, '') as string) ||
						binary.fileName ||
						'upload.bin';

					const presign = await apiRequest({
						method: 'POST',
						url: '/api/v1/b/file/upload',
						body: { file_name: fileName, content_length: buffer.length },
					});
					if (!presign.file_id || !presign.url) {
						throw new NodeOperationError(
							this.getNode(),
							'EditKits did not return an upload URL',
							{ itemIndex },
						);
					}

					// Upload the raw bytes to the presigned URL. The API docs say no
					// additional headers are required, so none are sent here.
					await uploadToPresignedUrl(this, presign.url as string, buffer);

					returnData.push({
						json: {
							file_id: presign.file_id,
							file_name: fileName,
							content_length: buffer.length,
							expires_at: presign.expires_at,
						},
						pairedItem: { item: itemIndex },
					});
					continue;
				}

				if (resource === 'file' && operation === 'preview') {
					const fileId = this.getNodeParameter('fileId', itemIndex) as string;
					const preview = await apiRequest({
						method: 'GET',
						url: '/api/v1/b/file/preview',
						qs: { file_id: fileId },
					});
					returnData.push({
						json: { file_id: fileId, url: preview.url },
						pairedItem: { item: itemIndex },
					});
					continue;
				}

				if (resource === 'job' && operation === 'create') {
					const tool = this.getNodeParameter('tool', itemIndex) as string;
					const fileId = this.getNodeParameter('fileId', itemIndex) as string;
					const outputQuality = this.getNodeParameter('outputQuality', itemIndex) as string;
					const jobName = this.getNodeParameter('jobName', itemIndex, '') as string;

					const toolProperties: IDataObject = { input: fileId };

					switch (tool) {
						case 'VIDEO_CAPTION': {
							const autogenerate = this.getNodeParameter(
								'autogenerate',
								itemIndex,
								true,
							) as boolean;
							const captionsFileId = this.getNodeParameter(
								'captionsFileId',
								itemIndex,
								'',
							) as string;
							toolProperties.autogenerate = autogenerate;
							if (autogenerate) {
								toolProperties.task = this.getNodeParameter(
									'captionTask',
									itemIndex,
									'transcribe',
								);
							} else if (captionsFileId) {
								toolProperties.captions_file = captionsFileId;
							}
							const outlineEnabled = this.getNodeParameter(
								'outlineEnabled',
								itemIndex,
								true,
							) as boolean;
							Object.assign(toolProperties, {
								preset: this.getNodeParameter('preset', itemIndex),
								font_family: this.getNodeParameter('fontFamily', itemIndex),
								font_size_percent: this.getNodeParameter(
									'fontSizePercent',
									itemIndex,
									10,
								),
								width: this.getNodeParameter('captionWidth', itemIndex, 'NORMAL'),
								position: this.getNodeParameter('captionPosition', itemIndex, 90),
								text_color: this.getNodeParameter('textColor', itemIndex, '#FFFFFF'),
								outline_enabled: outlineEnabled,
								accent_color: this.getNodeParameter(
									'accentColor',
									itemIndex,
									'#148CFC',
								),
								bg_color: this.getNodeParameter('bgColor', itemIndex, '#000000'),
								all_caps: this.getNodeParameter('allCaps', itemIndex, false),
							});
							if (outlineEnabled) {
								toolProperties.outline_color = this.getNodeParameter(
									'outlineColor',
									itemIndex,
									'#000000',
								);
								toolProperties.outline_width = this.getNodeParameter(
									'outlineWidth',
									itemIndex,
									11,
								);
							}
							break;
						}
						case 'TRANSCRIBE': {
							toolProperties.task = this.getNodeParameter(
								'transcribeTask',
								itemIndex,
								'transcribe',
							);
							toolProperties.output_format = this.getNodeParameter(
								'transcriptOutputFormat',
								itemIndex,
								'json',
							);
							break;
						}
						case 'VIDEO_DENOISE': {
							toolProperties.strength = this.getNodeParameter(
								'denoiseStrength',
								itemIndex,
								'medium',
							);
							break;
						}
						case 'VIDEO_TRIM': {
							toolProperties.start_time = this.getNodeParameter(
								'startTime',
								itemIndex,
								0,
							);
							toolProperties.end_time = this.getNodeParameter('endTime', itemIndex, 10);
							break;
						}
						case 'VIDEO_COMPRESS': {
							toolProperties.compression_strength = this.getNodeParameter(
								'compressionStrength',
								itemIndex,
								'MEDIUM',
							);
							const targetPercentage = this.getNodeParameter(
								'targetPercentage',
								itemIndex,
								'',
							);
							if (targetPercentage !== '' && targetPercentage !== undefined) {
								toolProperties.target_percentage = targetPercentage;
							}
							break;
						}
						case 'VIDEO_RESIZE': {
							toolProperties.output_width = this.getNodeParameter(
								'outputWidth',
								itemIndex,
								1920,
							);
							toolProperties.output_height = this.getNodeParameter(
								'outputHeight',
								itemIndex,
								1080,
							);
							toolProperties.stretch_strategy = this.getNodeParameter(
								'stretchStrategy',
								itemIndex,
								'fit',
							);
							toolProperties.background_color = this.getNodeParameter(
								'resizeBgColor',
								itemIndex,
								'#000000',
							);
							break;
						}
						case 'VIDEO_SPEED': {
							toolProperties.speed = this.getNodeParameter('speed', itemIndex, 2);
							break;
						}
						case 'VIDEO_FPS_CHANGE': {
							toolProperties.fps = this.getNodeParameter('fps', itemIndex, 30);
							break;
						}
						case 'VIDEO_CONVERT_TO_GIF': {
							toolProperties.start_time = this.getNodeParameter(
								'gifStartTime',
								itemIndex,
								0,
							);
							toolProperties.end_time = this.getNodeParameter(
								'gifEndTime',
								itemIndex,
								5,
							);
							toolProperties.fps = this.getNodeParameter('gifFps', itemIndex, 24);
							toolProperties.output_width = this.getNodeParameter(
								'gifWidth',
								itemIndex,
								480,
							);
							toolProperties.output_height = this.getNodeParameter(
								'gifHeight',
								itemIndex,
								270,
							);
							break;
						}
						default:
							// Tools without dedicated fields are configured through
							// "Parameters (JSON)" below.
							break;
					}

					const rawParameters = (this.getNodeParameter(
						'toolParameters',
						itemIndex,
						'',
					) as string) ?? '';
					if (typeof rawParameters === 'string' && rawParameters.trim() !== '') {
						let parsed: unknown;
						try {
							parsed = JSON.parse(rawParameters);
						} catch {
							throw new NodeOperationError(
								this.getNode(),
								'Parameters (JSON) is not valid JSON',
								{ itemIndex },
							);
						}
						if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
							throw new NodeOperationError(
								this.getNode(),
								'Parameters (JSON) must be a JSON object',
								{ itemIndex },
							);
						}
						Object.assign(toolProperties, parsed as IDataObject);
					}

					const pipelineMode = this.getNodeParameter(
						'pipelineMode',
						itemIndex,
						'single',
					) as string;
					const pipeline: IDataObject[] = [{ tool_id: tool, properties: toolProperties }];

					if (pipelineMode === 'multiple') {
						const stepsParam = this.getNodeParameter('steps', itemIndex, {}) as {
							step?: Array<{
								tool?: string;
								inputOverride?: string;
								parameters?: string;
							}>;
						};
						const additionalSteps = stepsParam.step ?? [];
						if (additionalSteps.length === 0) {
							throw new NodeOperationError(
								this.getNode(),
								'Pipeline mode needs at least one additional step',
								{
									itemIndex,
									description: 'Add a step below, or switch the Pipeline Mode back to Single Tool.',
								},
							);
						}

						let previousIndex = 0;
						for (const [offset, step] of additionalSteps.entries()) {
							if (!step.tool) {
								throw new NodeOperationError(
									this.getNode(),
									`Step ${offset + 2} is missing its tool`,
									{ itemIndex },
								);
							}
							const stepProperties: IDataObject = {};
							const override = (step.inputOverride ?? '').trim();
							stepProperties.input =
								override !== '' ? override : String(previousIndex);

							const rawStepParameters = (step.parameters ?? '').trim();
							if (rawStepParameters !== '') {
								let parsedStep: unknown;
								try {
									parsedStep = JSON.parse(rawStepParameters);
								} catch {
									throw new NodeOperationError(
										this.getNode(),
										`Step ${offset + 2} Parameters (JSON) is not valid JSON`,
										{ itemIndex },
									);
								}
								if (
									parsedStep === null ||
									typeof parsedStep !== 'object' ||
									Array.isArray(parsedStep)
								) {
									throw new NodeOperationError(
										this.getNode(),
										`Step ${offset + 2} Parameters (JSON) must be a JSON object`,
										{ itemIndex },
									);
								}
								Object.assign(stepProperties, parsedStep as IDataObject);
							}

							pipeline.push({ tool_id: step.tool, properties: stepProperties });
							previousIndex = offset + 1;
						}

						// Denoise and FPS change only make sense as the only tool in a job.
						const exclusiveTools = new Set([
							'VIDEO_DENOISE',
							'VIDEO_FPS_CHANGE',
							'AUDIO_DENOISE',
						]);
						const exclusive = pipeline
							.map((pipelineStep) => pipelineStep.tool_id as string)
							.find((pipelineTool) => exclusiveTools.has(pipelineTool));
						if (exclusive) {
							throw new NodeOperationError(
								this.getNode(),
								`${exclusive} cannot be combined with other tools`,
								{
									itemIndex,
									description:
										'Denoise and FPS change must run in their own single-tool job.',
								},
							);
						}
					}

					const jobPayload: IDataObject = {
						pipeline,
						output_properties: { output_quality: outputQuality },
					};
					if (jobName) {
						jobPayload.job_preview_name = jobName;
					}

					const job = await apiRequest({
						method: 'POST',
						url: '/api/v1/b/job',
						body: jobPayload,
					});
					if (!job.job_id) {
						throw new NodeOperationError(this.getNode(), 'EditKits did not return a job ID', {
							itemIndex,
						});
					}

					returnData.push({
						json: {
							job_id: job.job_id,
							tool,
							file_id: fileId,
							steps: pipeline.length,
						},
						pairedItem: { item: itemIndex },
					});
					continue;
				}

				if (resource === 'job' && operation === 'getStatus') {
					const jobId = this.getNodeParameter('jobId', itemIndex) as string;
					const status = await apiRequest({
						method: 'GET',
						url: '/api/v1/b/job/status',
						qs: { job_id: jobId },
					});
					returnData.push({
						json: { ...status, job_id: jobId },
						pairedItem: { item: itemIndex },
					});
					continue;
				}

				if (resource === 'job' && operation === 'wait') {
					const jobId = this.getNodeParameter('jobId', itemIndex) as string;
					const pollIntervalSeconds = Math.max(
						2,
						this.getNodeParameter('pollIntervalSeconds', itemIndex, 10) as number,
					);
					const maxWaitMinutes = this.getNodeParameter(
						'maxWaitMinutes',
						itemIndex,
						15,
					) as number;
					const deadline = Date.now() + maxWaitMinutes * 60_000;

					let last: IDataObject = {};
					let status = 'PENDING';
					for (;;) {
						last = await apiRequest({
							method: 'GET',
							url: '/api/v1/b/job/status',
							qs: { job_id: jobId },
						});
						status = String(last.status ?? '');
						if (status === 'COMPLETED') break;
						if (status === 'FAILED') {
							throw new NodeOperationError(
								this.getNode(),
								`EditKits job ${jobId} failed`,
								{
									itemIndex,
									description:
										'The job failed on the EditKits side. Check the job in the EditKits dashboard for details.',
								},
							);
						}
						if (Date.now() >= deadline) {
							throw new NodeOperationError(
								this.getNode(),
								`EditKits job ${jobId} did not finish within ${maxWaitMinutes} minutes`,
								{
									itemIndex,
									description: `Last status: ${status}. The job may still complete; check it later with "Get Status".`,
								},
							);
						}
						await sleep(pollIntervalSeconds * 1000);
					}

					returnData.push({
						json: { ...last, job_id: jobId },
						pairedItem: { item: itemIndex },
					});
					continue;
				}

				throw new NodeOperationError(
					this.getNode(),
					`Unsupported operation: ${resource}/${operation}`,
					{ itemIndex },
				);
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: itemIndex },
					});
					continue;
				}
				const httpError = error as { httpCode?: string; statusCode?: number };
				if (httpError.httpCode || httpError.statusCode) {
					throw new NodeApiError(this.getNode(), error as unknown as JsonObject, { itemIndex });
				}
				throw new NodeOperationError(this.getNode(), error as unknown as JsonObject, {
					itemIndex,
				});
			}
		}

		return [returnData];
	}
}

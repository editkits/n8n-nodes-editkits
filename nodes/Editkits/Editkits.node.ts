import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeProperties,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError, sleep } from 'n8n-workflow';

const DEFAULT_BASE_URL = 'https://api.editkits.com';

// Polling is intentionally fixed. Users cannot tune these values.
const POLL_INTERVAL_MS = 3000;
const JOB_MAX_WAIT_MS = 60 * 60 * 1000;
const FILE_COMMIT_MAX_WAIT_SECONDS = 5 * 60;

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
	{
		name: 'Video: Add Captions',
		value: 'VIDEO_CAPTION',
		description: 'Add AI-generated captions to a video with presets, fonts, colors, outline, shadow and positioning',
	},
	{
		name: 'Video: Transcribe',
		value: 'TRANSCRIBE',
		description: 'Transcribe speech to text or translate it, as JSON, SRT or VTT',
	},
	{
		name: 'Video: Denoise',
		value: 'VIDEO_DENOISE',
		description: 'Reduce background noise and hiss in a video\'s audio track',
	},
	{
		name: 'Video: Trim',
		value: 'VIDEO_TRIM',
		description: 'Cut a video to a start and end time',
	},
	{
		name: 'Video: Crop',
		value: 'VIDEO_CROP',
		description: 'Crop a video to a rectangle',
	},
	{
		name: 'Video: Resize',
		value: 'VIDEO_RESIZE',
		description: 'Resize a video to new dimensions with fit or fill',
	},
	{
		name: 'Video: Compress',
		value: 'VIDEO_COMPRESS',
		description: 'Reduce video file size with adjustable compression',
	},
	{
		name: 'Video: Change Speed',
		value: 'VIDEO_SPEED',
		description: 'Speed up or slow down a video',
	},
	{
		name: 'Video: Change FPS',
		value: 'VIDEO_FPS_CHANGE',
		description: 'Change a video\'s frame rate',
	},
	{
		name: 'Video: Reverse',
		value: 'VIDEO_REVERSE',
		description: 'Play a video backwards',
	},
	{
		name: 'Video: Loop',
		value: 'VIDEO_LOOP',
		description: 'Repeat a video to a target duration or loop count',
	},
	{
		name: 'Video: Rotate',
		value: 'VIDEO_ROTATE',
		description: 'Rotate or flip a video',
	},
	{
		name: 'Video: Extract Audio',
		value: 'VIDEO_EXTRACT_AUDIO',
		description: 'Extract the audio track from a video',
	},
	{
		name: 'Video: Convert to GIF',
		value: 'VIDEO_CONVERT_TO_GIF',
		description: 'Convert a video to an animated GIF',
	},
	{
		name: 'Video: Extract Frames',
		value: 'VIDEO_FRAME_EXTRACT',
		description: 'Extract still frames from a video as images',
	},
	{
		name: 'Video: Overlay Image',
		value: 'VIDEO_OVERLAY_IMG',
		description: 'Place an image over a video at a position and time range',
	},
	{
		name: 'Video: Overlay Video',
		value: 'VIDEO_OVERLAY_VID',
		description: 'Place another video over a video, optionally mixing the audio',
	},
	{
		name: 'Video: Join',
		value: 'VIDEO_JOIN',
		description: 'Join several video clips into one video',
	},
	{
		name: 'Video: Color Canvas',
		value: 'VIDEO_COLOR_CANVAS',
		description: 'Create a solid color video canvas with a set duration',
	},
	{
		name: 'Text: Animate',
		value: 'TEXT_ANIMATION',
		description: 'Render animated text layers with fonts, colors, outline, shadow and entrance or exit effects',
	},
	{
		name: 'Image: Resize',
		value: 'IMAGE_RESIZE',
		description: 'Resize an image to new dimensions with fit or fill',
	},
	{
		name: 'Image: Crop',
		value: 'IMAGE_CROP',
		description: 'Crop an image to a rectangle',
	},
	{
		name: 'Image: Rotate',
		value: 'IMAGE_ROTATE',
		description: 'Rotate or flip an image',
	},
	{
		name: 'Image: Compress',
		value: 'IMAGE_COMPRESS',
		description: 'Reduce image file size with adjustable compression',
	},
	{
		name: 'Image: Transparency',
		value: 'IMAGE_TRANSPARENCY',
		description: 'Adjust image transparency or alpha',
	},
	{
		name: 'Image: Overlay Image',
		value: 'IMAGE_OVERLAY_IMG',
		description: 'Place one image over another at a position',
	},
	{
		name: 'Image: Color Canvas',
		value: 'IMAGE_COLOR_CANVAS',
		description: 'Create a solid color image canvas',
	},
	{
		name: 'Image: Remove Background',
		value: 'IMAGE_REMOVE_BACKGROUND',
		description: 'Remove an image background with smooth or crisp edges and an optional replacement color',
	},
	{
		name: 'Image: Upscale',
		value: 'IMAGE_UPSCALE',
		description: 'Upscale an image to 2x or 4x, or enhance it at its original resolution',
	},
	{
		name: 'Audio: Trim',
		value: 'AUDIO_TRIM',
		description: 'Cut an audio file to a start and end time',
	},
	{
		name: 'Audio: Join',
		value: 'AUDIO_JOIN',
		description: 'Join several audio files into one with optional loudness normalization',
	},
	{
		name: 'Audio: Compress',
		value: 'AUDIO_COMPRESS',
		description: 'Reduce audio file size with adjustable compression',
	},
	{
		name: 'Audio: Denoise',
		value: 'AUDIO_DENOISE',
		description: 'Reduce background noise in an audio file',
	},
];

const QUALITY_OPTIONS = [
	{ name: 'Low', value: 'LOW', description: 'Smallest file and fastest processing' },
	{ name: 'Medium', value: 'MEDIUM', description: 'Balanced file size and quality' },
	{ name: 'High', value: 'HIGH', description: 'Better quality with a larger file' },
	{ name: 'Best', value: 'BEST', description: 'Maximum quality with the largest file' },
];

const CREDENTIALS = [{ name: 'editkitsApi', required: true }];

const EXCLUSIVE_TOOLS = new Set(['VIDEO_DENOISE', 'VIDEO_FPS_CHANGE', 'AUDIO_DENOISE']);

const MIME_EXTENSIONS: Record<string, string> = {
	'video/mp4': 'mp4',
	'video/quicktime': 'mov',
	'video/webm': 'webm',
	'video/x-matroska': 'mkv',
	'video/x-msvideo': 'avi',
	'video/x-ms-wmv': 'wmv',
	'video/3gpp': '3gp',
	'video/mpeg': 'mpg',
	'video/mp2t': 'ts',
	'image/jpeg': 'jpg',
	'image/png': 'png',
	'image/gif': 'gif',
	'image/webp': 'webp',
	'image/bmp': 'bmp',
	'image/tiff': 'tiff',
	'image/svg+xml': 'svg',
	'image/heic': 'heic',
	'image/heif': 'heif',
	'image/avif': 'avif',
	'audio/mpeg': 'mp3',
	'audio/wav': 'wav',
	'audio/x-wav': 'wav',
	'audio/ogg': 'ogg',
	'audio/aac': 'aac',
	'audio/mp4': 'm4a',
	'audio/flac': 'flac',
	'audio/x-flac': 'flac',
	'audio/opus': 'opus',
	'application/json': 'json',
	'text/vtt': 'vtt',
	'application/x-subrip': 'srt',
};

/** Detects the file extension from the leading bytes of the upload. */
export function sniffExtension(buffer: Buffer): string | null {
	const ascii = (start: number, end: number) => buffer.subarray(start, end).toString('latin1');

	if (buffer.length >= 12 && ascii(4, 8) === 'ftyp') return 'mp4';
	if (
		buffer.length >= 4 &&
		buffer[0] === 0x1a &&
		buffer[1] === 0x45 &&
		buffer[2] === 0xdf &&
		buffer[3] === 0xa3
	) {
		return 'webm';
	}
	if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
	if (
		buffer.length >= 8 &&
		buffer
			.subarray(0, 8)
			.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
	) {
		return 'png';
	}
	if (buffer.length >= 4 && ascii(0, 4) === 'GIF8') return 'gif';
	if (buffer.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE') return 'wav';
	if (buffer.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
	if (buffer.length >= 4 && ascii(0, 4) === 'OggS') return 'ogg';
	if (buffer.length >= 4 && ascii(0, 4) === 'fLaC') return 'flac';
	if (buffer.length >= 3 && ascii(0, 3) === 'ID3') return 'mp3';
	if (buffer.length >= 2 && buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0) return 'mp3';

	const head = buffer
		.subarray(0, 128)
		.toString('utf8')
		.replace(/^\uFEFF/, '')
		.trimStart();
	if (head.startsWith('WEBVTT')) return 'vtt';
	if (/^\d+\r?\n\d{2}:\d{2}:\d{2}[,.]\d{3}/.test(head)) return 'srt';
	if (head.startsWith('{') || head.startsWith('[')) return 'json';
	return null;
}

/** Keeps only the base name, with safe characters. */
export function sanitizeFileName(name: string): string {
	const base = name.split(/[\\/]/).pop() ?? '';
	return base
		.replace(/[^A-Za-z0-9._ -]+/g, '_')
		.trim()
		.slice(0, 120);
}

/** Replaces (or adds) the extension of a sanitized file name. */
export function withExtension(name: string, extension: string): string {
	const base = sanitizeFileName(name).replace(/\.[^.]*$/, '');
	return `${base || 'upload'}.${extension}`;
}

/**
 * Polls the file status endpoint until the upload is committed, rejected or
 * the wait expires. Extracted so the state machine can be unit-tested with a
 * fake status fetcher.
 */
export async function pollFileStatus(
	fetchStatus: () => Promise<IDataObject>,
	options: {
		maxWaitSeconds: number;
		sleepFn?: (ms: number) => Promise<unknown>;
		now?: () => number;
	},
): Promise<IDataObject> {
	const sleepFn = options.sleepFn ?? sleep;
	const now = options.now ?? Date.now;
	const deadline = now() + options.maxWaitSeconds * 1000;

	for (;;) {
		const status = await fetchStatus();
		const code = String(status.status ?? '').toUpperCase();

		if (code === 'COMMITTED') return status;

		if (code === 'ERROR') {
			throw Object.assign(new Error('EditKits could not analyse the file'), {
				fileStatus: code,
			});
		}

		if (code === 'EXPIRED' || code === 'USER_DELETED' || code === 'USER_DELETE_COMMITTED') {
			throw Object.assign(new Error(`The file is no longer available (status ${code})`), {
				fileStatus: code,
			});
		}

		if (now() >= deadline) {
			throw Object.assign(
				new Error(`The file was not committed within ${options.maxWaitSeconds} seconds`),
				{ fileStatus: code || 'UNKNOWN' },
			);
		}

		await sleepFn(POLL_INTERVAL_MS);
	}
}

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

interface ToolValueSpec {
	/** Parameter name used inside the step. */
	name: string;
	label: string;
	type: 'options' | 'string' | 'number' | 'boolean' | 'color' | 'json';
	/** API property name; defaults to `name`. */
	apiName?: string;
	default?: string | number | boolean;
	options?: Array<{ name: string; value: string }>;
	typeOptions?: Record<string, unknown>;
	description?: string;
	placeholder?: string;
	/** Skip the field when the value is an empty string. */
	omitIfEmpty?: boolean;
}

interface ToolFieldSpec extends ToolValueSpec {
	/** Only send this field when the referenced step fields match. */
	conditions?: Array<{ field: string; values: Array<string | number | boolean> }>;
}

interface ToolCollectionSpec {
	kind: 'collection';
	name: string;
	label: string;
	/** API property name; defaults to `name`. */
	apiName?: string;
	/** Key used for the collection items. */
	itemKey: string;
	itemLabel: string;
	placeholder?: string;
	description?: string;
	/** Map a single item value to an array of strings instead of objects. */
	arrayOfPrimitives?: boolean;
	values: ToolValueSpec[];
}

type ToolSpec = ToolFieldSpec | ToolCollectionSpec;

function enumOptions(values: string[]): Array<{ name: string; value: string }> {
	return values.map((value) => ({
		name: value
			.toLowerCase()
			.split('_')
			.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
			.join(' '),
		value,
	}));
}

const ANIMATED_FONTS = enumOptions([
	'MONTSERRAT', 'POPPINS', 'RUBIK', 'OSWALD',
	'BEBAS_NEUE', 'ANTON', 'ARCHIVO_BLACK', 'ALFA_SLAB_ONE', 'LILITA_ONE', 'RIGHTEOUS',
	'BANGERS', 'PERMANENT_MARKER', 'CAVEAT', 'PACIFICO',
	'PLAYFAIR_DISPLAY',
	'ROBOTO', 'INTER', 'LATO', 'OPEN_SANS', 'NUNITO', 'QUICKSAND', 'RALEWAY',
	'SPACE_GROTESK', 'LOBSTER', 'CINZEL',
	'DANCING_SCRIPT', 'KALAM', 'SATISFY', 'INDIE_FLOWER', 'SHADOWS_INTO_LIGHT', 'SACRAMENTO',
]);

const ANIMATED_ENTRANCES = enumOptions([
	'FADE_IN', 'FADE_IN_DOWN', 'FADE_IN_LEFT', 'FADE_IN_RIGHT', 'FADE_IN_UP',
	'ZOOM_IN', 'BOUNCE_IN', 'FLIP_IN_X', 'FLIP_IN_Y', 'ROTATE_IN', 'JACK_IN_THE_BOX',
	'ROLL_IN', 'LIGHT_SPEED_IN_RIGHT', 'ATTN_BOUNCE', 'ATTN_FLASH', 'ATTN_PULSE',
	'ATTN_RUBBER_BAND', 'ATTN_SHAKE_X', 'ATTN_SWING', 'ATTN_TADA', 'ATTN_FLIP',
	'ANIM_SWIRL_IN_FWD', 'ANIM_TRACKING_IN_EXPAND', 'ANIM_TRACKING_IN_CONTRACT',
	'ANIM_TEXT_POP_UP_TOP', 'CHAR_FADE', 'CHAR_POP', 'CHAR_RISE', 'CHAR_TYPE', 'NONE',
]);

const ANIMATED_EXITS = enumOptions([
	'FADE_OUT', 'FADE_OUT_DOWN', 'FADE_OUT_LEFT', 'FADE_OUT_RIGHT', 'FADE_OUT_UP',
	'ZOOM_OUT', 'BOUNCE_OUT', 'FLIP_OUT_X', 'FLIP_OUT_Y', 'ROTATE_OUT', 'HINGE',
	'ROLL_OUT', 'LIGHT_SPEED_OUT_RIGHT', 'ANIM_SWIRL_OUT_FWD',
	'ANIM_TRACKING_OUT_EXPAND', 'ANIM_TRACKING_OUT_CONTRACT', 'CHAR_FADE_OUT',
	'CHAR_POP_OUT',
]);

const ANIMATION_SPEEDS = enumOptions(['VERY_SLOW', 'SLOW', 'DEFAULT', 'FAST', 'VERY_FAST']);

export const TOOL_FIELD_SPECS: Record<string, ToolSpec[]> = {
	VIDEO_CAPTION: [
		{
			name: 'autogenerate',
			label: 'Autogenerate Captions',
			type: 'boolean',
			default: true,
			description:
				'Whether to generate captions from the audio with speech-to-text. Turn off to use your own captions file.',
		},
		{
			name: 'captionTask',
			label: 'Task',
			type: 'options',
			apiName: 'task',
			options: [
				{ name: 'Transcribe (Original Language)', value: 'transcribe' },
				{ name: 'Translate (English Captions)', value: 'translate' },
			],
			default: 'transcribe',
			conditions: [{ field: 'autogenerate', values: [true] }],
			description:
				'Whether the generated captions keep the original language or are translated to English',
		},
		{
			name: 'captionsFileId',
			label: 'Captions File ID',
			type: 'string',
			apiName: 'captions_file',
			default: '',
			conditions: [{ field: 'autogenerate', values: [false] }],
			description:
				'ID of an uploaded captions file (word-level JSON, or cue-level VTT/SRT) to burn in instead of transcribing',
		},
		{
			name: 'preset',
			label: 'Preset',
			type: 'options',
			options: CAPTION_PRESETS,
			default: 'FOCUS_POP_HIGHLIGHT',
			description: 'Caption animation preset',
		},
		{
			name: 'fontFamily',
			label: 'Font',
			type: 'options',
			apiName: 'font_family',
			options: CAPTION_FONTS,
			default: 'BEBAS_NEUE',
			description: 'Bundled caption font family',
		},
		{
			name: 'fontSizePercent',
			label: 'Font Size (%)',
			type: 'number',
			apiName: 'font_size_percent',
			typeOptions: { minValue: 1, maxValue: 15 },
			default: 10,
			description: 'Caption font size as a percentage of the video height (1 to 15)',
		},
		{
			name: 'captionWidth',
			label: 'Caption Width',
			type: 'options',
			apiName: 'width',
			options: [
				{ name: 'Narrow (30%)', value: 'NARROW' },
				{ name: 'Normal (60%)', value: 'NORMAL' },
				{ name: 'Wide (90%)', value: 'WIDE' },
			],
			default: 'NORMAL',
			description: 'Maximum caption width as a percentage of the video width',
		},
		{
			name: 'captionPosition',
			label: 'Vertical Position (%)',
			type: 'number',
			apiName: 'position',
			typeOptions: { minValue: 0, maxValue: 100 },
			default: 90,
			description: 'Vertical position from the top of the video (0 = top, 100 = bottom)',
		},
		{
			name: 'textColor',
			label: 'Text Color',
			type: 'color',
			apiName: 'text_color',
			default: '#FFFFFF',
			description: 'Caption text color (hex)',
		},
		{
			name: 'outlineEnabled',
			label: 'Outline',
			type: 'boolean',
			apiName: 'outline_enabled',
			default: true,
			description: 'Whether to draw an outline around the letters for readability',
		},
		{
			name: 'outlineColor',
			label: 'Outline Color',
			type: 'color',
			apiName: 'outline_color',
			default: '#000000',
			conditions: [{ field: 'outlineEnabled', values: [true] }],
			description: 'Caption outline color (hex)',
		},
		{
			name: 'outlineWidth',
			label: 'Outline Width',
			type: 'number',
			apiName: 'outline_width',
			typeOptions: { minValue: 0, maxValue: 25 },
			default: 11,
			conditions: [{ field: 'outlineEnabled', values: [true] }],
			description: 'Outline width as a percentage of the font size',
		},
		{
			name: 'shadowColor',
			label: 'Shadow Color',
			type: 'string',
			apiName: 'shadow_color',
			default: '#0000008c',
			description: 'Drop shadow color, with alpha as #RRGGBBAA',
		},
		{
			name: 'shadowBlur',
			label: 'Shadow Blur',
			type: 'number',
			apiName: 'shadow_blur',
			typeOptions: { minValue: 0, maxValue: 15 },
			default: 2,
			description: 'Drop shadow blur as a percentage of the font size',
		},
		{
			name: 'shadowOffsetX',
			label: 'Shadow Offset X',
			type: 'number',
			apiName: 'shadow_offset_x',
			typeOptions: { minValue: -20, maxValue: 20 },
			default: 5,
			description: 'Horizontal shadow offset (negative moves left)',
		},
		{
			name: 'shadowOffsetY',
			label: 'Shadow Offset Y',
			type: 'number',
			apiName: 'shadow_offset_y',
			typeOptions: { minValue: -20, maxValue: 20 },
			default: 5,
			description: 'Vertical shadow offset (negative moves up)',
		},
		{
			name: 'accentColor',
			label: 'Accent Color',
			type: 'color',
			apiName: 'accent_color',
			default: '#148CFC',
			description: 'Accent/highlight color used by the preset (hex)',
		},
		{
			name: 'bgColor',
			label: 'Background Color',
			type: 'color',
			apiName: 'bg_color',
			default: '#000000',
			description: 'Background box color for presets that draw one (hex)',
		},
		{
			name: 'allCaps',
			label: 'All Caps',
			type: 'boolean',
			apiName: 'all_caps',
			default: false,
			description: 'Whether to uppercase the caption text',
		},
	],
	TRANSCRIBE: [
		{
			name: 'transcribeTask',
			label: 'Task',
			type: 'options',
			apiName: 'task',
			options: [
				{ name: 'Transcribe (Original Language)', value: 'transcribe' },
				{ name: 'Translate (English)', value: 'translate' },
			],
			default: 'transcribe',
			description: 'Whether the transcript keeps the original language or is translated to English',
		},
		{
			name: 'transcriptOutputFormat',
			label: 'Output Format',
			type: 'options',
			apiName: 'output_format',
			options: [
				{ name: 'JSON (Word-Level Timestamps)', value: 'json' },
				{ name: 'SRT', value: 'srt' },
				{ name: 'VTT', value: 'vtt' },
			],
			default: 'json',
			description: 'Format of the transcript file',
		},
	],
	VIDEO_DENOISE: [
		{
			name: 'denoiseStrength',
			label: 'Strength',
			type: 'options',
			apiName: 'strength',
			options: [
				{ name: 'Low (Light Grain)', value: 'low' },
				{ name: 'Medium (Recommended)', value: 'medium' },
				{ name: 'High (Heavy Noise)', value: 'high' },
			],
			default: 'medium',
			description: 'AI denoising strength',
		},
	],
	VIDEO_TRIM: [
		{
			name: 'startTime',
			label: 'Start Time (Seconds)',
			type: 'number',
			apiName: 'start_time',
			default: 0,
			description: 'Start of the trimmed segment in seconds',
		},
		{
			name: 'endTime',
			label: 'End Time (Seconds)',
			type: 'number',
			apiName: 'end_time',
			default: 10,
			description: 'End of the trimmed segment in seconds',
		},
	],
	VIDEO_COMPRESS: [
		{
			name: 'compressionStrength',
			label: 'Compression Strength',
			type: 'options',
			apiName: 'compression_strength',
			options: [
				{ name: 'Low', value: 'LOW' },
				{ name: 'Medium', value: 'MEDIUM' },
				{ name: 'High', value: 'HIGH' },
			],
			default: 'MEDIUM',
			description: 'How aggressively to compress the video',
		},
		{
			name: 'targetPercentage',
			label: 'Target Size (%)',
			type: 'number',
			apiName: 'target_percentage',
			typeOptions: { minValue: 1, maxValue: 100 },
			default: '',
			omitIfEmpty: true,
			description:
				'Optional target output size as a percentage of the original file size. Leave empty to use the strength preset.',
		},
	],
	VIDEO_RESIZE: [
		{
			name: 'outputWidth',
			label: 'Width (Pixels)',
			type: 'number',
			apiName: 'output_width',
			default: 1920,
			description: 'Output width in pixels',
		},
		{
			name: 'outputHeight',
			label: 'Height (Pixels)',
			type: 'number',
			apiName: 'output_height',
			default: 1080,
			description: 'Output height in pixels',
		},
		{
			name: 'stretchStrategy',
			label: 'Stretch Strategy',
			type: 'options',
			apiName: 'stretch_strategy',
			options: [
				{ name: 'Fit (Letterbox)', value: 'fit' },
				{ name: 'Fill (Crop)', value: 'fill' },
			],
			default: 'fit',
			description: 'How to handle aspect ratio differences',
		},
		{
			name: 'resizeBgColor',
			label: 'Background Color',
			type: 'color',
			apiName: 'background_color',
			default: '#000000',
			description: 'Background color used when fitting (hex)',
		},
	],
	VIDEO_SPEED: [
		{
			name: 'speed',
			label: 'Speed',
			type: 'number',
			typeOptions: { minValue: 0.5, maxValue: 10 },
			default: 2,
			description: 'Speed multiplier (0.5 = half speed, 2 = double speed)',
		},
	],
	VIDEO_FPS_CHANGE: [
		{
			name: 'fps',
			label: 'Target FPS',
			type: 'number',
			typeOptions: { minValue: 1, maxValue: 120 },
			default: 30,
			description:
				'Target frame rate. Must differ from the source; values above it use AI frame interpolation.',
		},
	],
	VIDEO_CONVERT_TO_GIF: [
		{
			name: 'gifStartTime',
			label: 'Start Time (Seconds)',
			type: 'number',
			apiName: 'start_time',
			default: 0,
			description: 'Start of the GIF segment in seconds',
		},
		{
			name: 'gifEndTime',
			label: 'End Time (Seconds)',
			type: 'number',
			apiName: 'end_time',
			default: 5,
			description: 'End of the GIF segment in seconds',
		},
		{
			name: 'gifFps',
			label: 'GIF FPS',
			type: 'number',
			apiName: 'fps',
			typeOptions: { minValue: 5, maxValue: 30 },
			default: 24,
			description: 'Frames per second of the GIF',
		},
		{
			name: 'gifWidth',
			label: 'GIF Width (Pixels)',
			type: 'number',
			apiName: 'output_width',
			default: 480,
			description: 'Output GIF width in pixels',
		},
		{
			name: 'gifHeight',
			label: 'GIF Height (Pixels)',
			type: 'number',
			apiName: 'output_height',
			default: 270,
			description: 'Output GIF height in pixels',
		},
	],
	VIDEO_CROP: [
		{ name: 'x', label: 'X (Pixels)', type: 'number', typeOptions: { minValue: 0 }, default: 0, description: 'Left edge of the crop area' },
		{ name: 'y', label: 'Y (Pixels)', type: 'number', typeOptions: { minValue: 0 }, default: 0, description: 'Top edge of the crop area' },
		{ name: 'width', label: 'Width (Pixels)', type: 'number', typeOptions: { minValue: 10 }, default: 100, description: 'Width of the crop area' },
		{ name: 'height', label: 'Height (Pixels)', type: 'number', typeOptions: { minValue: 10 }, default: 100, description: 'Height of the crop area' },
	],
	VIDEO_REVERSE: [],
	VIDEO_LOOP: [
		{ name: 'duration', label: 'Loop Duration (Seconds)', type: 'number', typeOptions: { minValue: 0.1 }, default: 5, description: 'Duration of the looped output in seconds' },
	],
	VIDEO_ROTATE: [
		{ name: 'rotate', label: 'Rotation', type: 'number', typeOptions: { minValue: 0, maxValue: 3 }, default: 0, description: '0 = none, 1 = 90 degrees clockwise, 2 = 180 degrees, 3 = 270 degrees clockwise' },
		{ name: 'flip_horizontal', label: 'Flip Horizontal', type: 'boolean', default: false, description: 'Mirror the video left to right' },
		{ name: 'flip_vertical', label: 'Flip Vertical', type: 'boolean', default: false, description: 'Mirror the video top to bottom' },
	],
	VIDEO_EXTRACT_AUDIO: [],
	VIDEO_FRAME_EXTRACT: [
		{ name: 'frame_time', label: 'Frame Time (Seconds)', type: 'number', typeOptions: { minValue: 0 }, default: 0, description: 'Time of the frame to extract' },
	],
	VIDEO_OVERLAY_IMG: [
		{ name: 'overlay', label: 'Overlay Image File ID', type: 'string', default: '', description: 'File ID of the image to overlay' },
		{ name: 'x', label: 'X (Pixels)', type: 'number', default: 0, description: 'Horizontal position of the overlay' },
		{ name: 'y', label: 'Y (Pixels)', type: 'number', default: 0, description: 'Vertical position of the overlay' },
		{ name: 'start_time', label: 'Start Time (Seconds)', type: 'number', typeOptions: { minValue: 0, maxValue: 36000 }, default: 0, description: 'When the overlay starts showing' },
		{ name: 'end_time', label: 'End Time (Seconds)', type: 'number', typeOptions: { minValue: 0, maxValue: 36000 }, default: 10, description: 'When the overlay stops showing' },
	],
	VIDEO_OVERLAY_VID: [
		{ name: 'overlay', label: 'Overlay Video File ID', type: 'string', default: '', description: 'File ID of the video to overlay' },
		{ name: 'x', label: 'X (Pixels)', type: 'number', default: 0, description: 'Horizontal position of the overlay' },
		{ name: 'y', label: 'Y (Pixels)', type: 'number', default: 0, description: 'Vertical position of the overlay' },
		{ name: 'start_time', label: 'Start Time (Seconds)', type: 'number', typeOptions: { minValue: 0, maxValue: 36000 }, default: 0, description: 'When the overlay starts playing' },
		{ name: 'mix_audio', label: 'Mix Audio', type: 'boolean', default: true, description: 'Whether to mix the audio of both videos' },
	],
	VIDEO_JOIN: [
		{
			kind: 'collection', name: 'input_files', label: 'Input Files', apiName: 'input_data',
			itemKey: 'file', itemLabel: 'Input File', placeholder: 'Add File',
			description: 'Video files to join, in order',
			values: [
				{ name: 'input', label: 'File ID', type: 'string', default: '', description: 'File ID to append' },
				{ name: 'duration', label: 'Duration (Seconds)', type: 'number', typeOptions: { minValue: 0.1 }, default: 5, description: 'How long this input plays' },
			],
		},
		{ name: 'output_width', label: 'Output Width (Pixels)', type: 'number', default: 1920, description: 'Width of the joined output' },
		{ name: 'output_height', label: 'Output Height (Pixels)', type: 'number', default: 1080, description: 'Height of the joined output' },
		{ name: 'stretch_strategy', label: 'Stretch Strategy', type: 'options', options: [{ name: 'Fit (Letterbox)', value: 'fit' }, { name: 'Fill (Crop)', value: 'fill' }], default: 'fit', description: 'How to handle inputs with a different aspect ratio' },
		{ name: 'background_color', label: 'Background Color', type: 'color', default: '#000000', description: 'Background color used when fitting' },
		{ name: 'frame_rate', label: 'Frame Rate (FPS)', type: 'number', typeOptions: { minValue: 1, maxValue: 120 }, default: 30, description: 'Frame rate of the joined output' },
	],
	VIDEO_COLOR_CANVAS: [
		{ name: 'output_width', label: 'Output Width (Pixels)', type: 'number', default: 1920, description: 'Width of the canvas' },
		{ name: 'output_height', label: 'Output Height (Pixels)', type: 'number', default: 1080, description: 'Height of the canvas' },
		{ name: 'color', label: 'Canvas Color', type: 'color', default: '#000000', description: 'Canvas color (hex)' },
		{ name: 'duration', label: 'Duration (Seconds)', type: 'number', typeOptions: { minValue: 0.1 }, default: 10, description: 'Length of the generated video' },
	],
	TEXT_ANIMATION: [
		{
			kind: 'collection', name: 'text_layers', label: 'Text Layers', apiName: 'text_layers',
			itemKey: 'layer', itemLabel: 'Text Layer', placeholder: 'Add Layer',
			description: 'Animated text layers to render, in order',
			values: [
				{ name: 'text', label: 'Text', type: 'string', default: '', description: 'Text to render (up to 200 characters)' },
				{ name: 'animation', label: 'Entrance Animation', type: 'options', options: ANIMATED_ENTRANCES, default: 'FADE_IN', description: 'How the layer enters' },
				{ name: 'animation_out', label: 'Exit Animation', type: 'options', options: ANIMATED_EXITS, default: 'FADE_OUT', description: 'How the layer exits' },
				{ name: 'in_speed', label: 'Entrance Speed', type: 'options', options: ANIMATION_SPEEDS, default: 'DEFAULT', description: 'How long the entrance animation plays' },
				{ name: 'out_speed', label: 'Exit Speed', type: 'options', options: ANIMATION_SPEEDS, default: 'DEFAULT', description: 'How long the exit animation plays' },
				{ name: 'start_seconds', label: 'Start (Seconds)', type: 'number', typeOptions: { minValue: 0 }, default: 0, description: 'When the layer appears' },
				{ name: 'duration_seconds', label: 'Stay Duration (Seconds)', type: 'number', typeOptions: { minValue: 0.1, maxValue: 600 }, default: 3, description: 'How long the layer stays on screen' },
				{ name: 'font', label: 'Font', type: 'options', options: ANIMATED_FONTS, default: 'ANTON', description: 'Bundled font family' },
				{ name: 'font_weight', label: 'Font Weight', type: 'number', default: 700, description: 'Weight to render: 400, 700 or 900' },
				{ name: 'size_percent', label: 'Size (%)', type: 'number', typeOptions: { minValue: 1, maxValue: 50 }, default: 8, description: 'Text size as a percentage of the canvas height' },
				{ name: 'text_align', label: 'Text Align', type: 'options', options: [{ name: 'Left', value: 'LEFT' }, { name: 'Center', value: 'CENTER' }, { name: 'Right', value: 'RIGHT' }], default: 'CENTER', description: 'Alignment of multi-line text' },
				{ name: 'text_color', label: 'Text Color', type: 'color', default: '#ffffff', description: 'Text fill color' },
				{ name: 'outline_color', label: 'Outline Color', type: 'string', default: '', placeholder: '#111827', omitIfEmpty: true, description: 'Optional outline color. Leave empty for no outline.' },
				{ name: 'outline_width', label: 'Outline Width', type: 'number', typeOptions: { minValue: 0, maxValue: 25 }, default: 7, description: 'Outline width as a percentage of the font size' },
				{ name: 'shadow_color', label: 'Shadow Color', type: 'string', default: '#0000008c', description: 'Shadow color, alpha as #RRGGBBAA' },
				{ name: 'shadow_blur', label: 'Shadow Blur', type: 'number', typeOptions: { minValue: 0, maxValue: 15 }, default: 0, description: 'Shadow blur as a percentage of the font size' },
				{ name: 'shadow_offset_x', label: 'Shadow Offset X', type: 'number', typeOptions: { minValue: -20, maxValue: 20 }, default: 5, description: 'Horizontal shadow offset' },
				{ name: 'shadow_offset_y', label: 'Shadow Offset Y', type: 'number', typeOptions: { minValue: -20, maxValue: 20 }, default: 5, description: 'Vertical shadow offset' },
				{ name: 'background_color', label: 'Background Color', type: 'string', default: '', placeholder: '#111827', omitIfEmpty: true, description: 'Optional background strip color. Leave empty for none.' },
				{ name: 'background_radius', label: 'Background Radius', type: 'number', typeOptions: { minValue: 0, maxValue: 50 }, default: 14, description: 'Corner radius as a percentage of the font size' },
				{ name: 'background_padding', label: 'Background Padding', type: 'number', typeOptions: { minValue: 0, maxValue: 50 }, default: 19, description: 'Padding as a percentage of the font size' },
				{ name: 'x_percent', label: 'X Position (%)', type: 'number', typeOptions: { minValue: -50, maxValue: 150 }, default: 50, description: 'Layer center X as a percentage of the width' },
				{ name: 'y_percent', label: 'Y Position (%)', type: 'number', typeOptions: { minValue: -50, maxValue: 150 }, default: 50, description: 'Layer center Y as a percentage of the height' },
				{ name: 'rotation', label: 'Rotation (Degrees)', type: 'number', typeOptions: { minValue: -15, maxValue: 15 }, default: 0, description: 'Tilt of the layer' },
				{ name: 'all_caps', label: 'All Caps', type: 'boolean', default: false, description: 'Render the text in uppercase' },
			],
		},
	],
	IMAGE_RESIZE: [
		{ name: 'output_width', label: 'Width (Pixels)', type: 'number', default: 800, description: 'Output width in pixels' },
		{ name: 'output_height', label: 'Height (Pixels)', type: 'number', default: 500, description: 'Output height in pixels' },
		{ name: 'stretch_strategy', label: 'Stretch Strategy', type: 'options', options: [{ name: 'Fit (Letterbox)', value: 'fit' }, { name: 'Fill (Crop)', value: 'fill' }], default: 'fit', description: 'How to handle aspect ratio differences' },
		{ name: 'background_color', label: 'Background Color', type: 'color', default: '#000000', description: 'Background used when fitting' },
	],
	IMAGE_CROP: [
		{ name: 'x', label: 'X (Pixels)', type: 'number', typeOptions: { minValue: 0 }, default: 0, description: 'Left edge of the crop area' },
		{ name: 'y', label: 'Y (Pixels)', type: 'number', typeOptions: { minValue: 0 }, default: 0, description: 'Top edge of the crop area' },
		{ name: 'width', label: 'Width (Pixels)', type: 'number', typeOptions: { minValue: 10 }, default: 100, description: 'Width of the crop area' },
		{ name: 'height', label: 'Height (Pixels)', type: 'number', typeOptions: { minValue: 10 }, default: 100, description: 'Height of the crop area' },
	],
	IMAGE_ROTATE: [
		{ name: 'rotate', label: 'Rotation', type: 'number', typeOptions: { minValue: 0, maxValue: 3 }, default: 0, description: '0 = none, 1 = 90 degrees clockwise, 2 = 180 degrees, 3 = 270 degrees clockwise' },
		{ name: 'flip_horizontal', label: 'Flip Horizontal', type: 'boolean', default: false, description: 'Mirror the image left to right' },
		{ name: 'flip_vertical', label: 'Flip Vertical', type: 'boolean', default: false, description: 'Mirror the image top to bottom' },
	],
	IMAGE_COMPRESS: [
		{ name: 'compression_strength', label: 'Compression Strength', type: 'options', options: [{ name: 'Low', value: 'LOW' }, { name: 'Medium', value: 'MEDIUM' }, { name: 'High', value: 'HIGH' }], default: 'MEDIUM', description: 'How aggressively to compress the image' },
		{ name: 'target_percentage', label: 'Target Size (%)', type: 'number', typeOptions: { minValue: 1, maxValue: 100 }, default: '', omitIfEmpty: true, description: 'Optional target size as a percentage of the original' },
	],
	IMAGE_TRANSPARENCY: [
		{ name: 'transparency_percentage', label: 'Transparency (%)', type: 'number', typeOptions: { minValue: 1, maxValue: 100 }, default: 50, description: 'Target transparency percentage' },
	],
	IMAGE_OVERLAY_IMG: [
		{ name: 'overlay', label: 'Overlay Image File ID', type: 'string', default: '', description: 'File ID of the image to overlay' },
		{ name: 'x', label: 'X (Pixels)', type: 'number', default: 0, description: 'Horizontal position of the overlay' },
		{ name: 'y', label: 'Y (Pixels)', type: 'number', default: 0, description: 'Vertical position of the overlay' },
	],
	IMAGE_COLOR_CANVAS: [
		{ name: 'output_width', label: 'Output Width (Pixels)', type: 'number', default: 1920, description: 'Width of the canvas' },
		{ name: 'output_height', label: 'Output Height (Pixels)', type: 'number', default: 1080, description: 'Height of the canvas' },
		{ name: 'color', label: 'Canvas Color', type: 'color', default: '#000000', description: 'Canvas color (hex)' },
	],
	IMAGE_REMOVE_BACKGROUND: [
		{ name: 'mode', label: 'Mode', type: 'options', options: [{ name: 'Default (Fast)', value: 'DEFAULT' }, { name: 'High (Better Edges)', value: 'HIGH' }, { name: 'Ultra (Treated as High)', value: 'ULTRA' }], default: 'DEFAULT', description: 'Processing mode' },
		{ name: 'edge', label: 'Edge', type: 'options', options: [{ name: 'Smooth', value: 'smooth' }, { name: 'Crisp', value: 'crisp' }], default: 'smooth', description: 'Edge smoothing preset' },
		{ name: 'background', label: 'Background', type: 'string', default: 'transparent', description: 'transparent for alpha, or a hex color like #FF0000' },
		{ name: 'max_size', label: 'Max Size (Pixels)', type: 'number', typeOptions: { minValue: -1, maxValue: 4096 }, default: -1, description: 'Longest edge limit: -1, 1024, 2048 or 4096' },
	],
	IMAGE_UPSCALE: [
		{ name: 'output_resolution', label: 'Output Resolution', type: 'options', options: [{ name: 'Original (Enhanced)', value: 'original' }, { name: '2x', value: '2x' }, { name: '4x', value: '4x' }], default: 'original', description: 'Target resolution. 2x and 4x need a longest edge of 1920px or less.' },
	],
	AUDIO_TRIM: [
		{ name: 'start_time', label: 'Start Time (Seconds)', type: 'number', typeOptions: { minValue: 0 }, default: 0, description: 'Start of the trimmed segment' },
		{ name: 'end_time', label: 'End Time (Seconds)', type: 'number', typeOptions: { minValue: 0 }, default: 30, description: 'End of the trimmed segment' },
	],
	AUDIO_JOIN: [
		{
			kind: 'collection', name: 'audio_files', label: 'Audio Files', apiName: 'input',
			itemKey: 'file', itemLabel: 'Audio File', placeholder: 'Add File',
			arrayOfPrimitives: true,
			description: 'Audio files to join, in order',
			values: [{ name: 'fileId', label: 'File ID', type: 'string', default: '', description: 'File ID of an audio file' }],
		},
		{ name: 'normalize', label: 'Normalize Loudness', type: 'boolean', default: true, description: 'Apply loudness normalization to the joined audio' },
	],
	AUDIO_COMPRESS: [
		{ name: 'compression_strength', label: 'Compression Strength', type: 'options', options: [{ name: 'Low', value: 'LOW' }, { name: 'Medium', value: 'MEDIUM' }, { name: 'High', value: 'HIGH' }], default: 'MEDIUM', description: 'How aggressively to compress the audio' },
		{ name: 'target_percentage', label: 'Target Size (%)', type: 'number', typeOptions: { minValue: 1, maxValue: 100 }, default: '', omitIfEmpty: true, description: 'Optional target size as a percentage of the original' },
	],
	AUDIO_DENOISE: [
		{ name: 'intensity', label: 'Intensity', type: 'number', typeOptions: { minValue: 0, maxValue: 100 }, default: 50, description: 'Noise reduction intensity: 0 is light cleanup, 100 is maximum denoising' },
	],
};

type ShowConditions = Record<string, Array<string | number | boolean>>;

/** Builds the per-tool value definitions shared by every step in the collection. */
function buildToolFieldValues(): INodeProperties[] {
	const values: INodeProperties[] = [];
	for (const [tool, specs] of Object.entries(TOOL_FIELD_SPECS)) {
		for (const spec of specs) {
			const show: ShowConditions = { tool: [tool] };

			if ('kind' in spec) {
				values.push({
					displayName: spec.label,
					name: spec.name,
					type: 'fixedCollection',
					typeOptions: { multipleValues: true },
					placeholder: spec.placeholder ?? 'Add Item',
					default: { [spec.itemKey]: [{}] },
					displayOptions: { show },
					options: [
						{
							name: spec.itemKey,
							displayName: spec.itemLabel,
							values: spec.values.map((valueSpec) => ({
								displayName: valueSpec.label,
								name: valueSpec.name,
								type: valueSpec.type,
								...(valueSpec.type === 'options' ? { noDataExpression: true } : {}),
								...(valueSpec.options ? { options: valueSpec.options } : {}),
								...(valueSpec.typeOptions ? { typeOptions: valueSpec.typeOptions } : {}),
								default: valueSpec.default,
								...(valueSpec.description ? { description: valueSpec.description } : {}),
								...(valueSpec.placeholder ? { placeholder: valueSpec.placeholder } : {}),
							})),
						},
					],
					...(spec.description ? { description: spec.description } : {}),
				});
				continue;
			}

			for (const condition of spec.conditions ?? []) {
				show[condition.field] = condition.values;
			}
			values.push({
				displayName: spec.label,
				name: spec.name,
				type: spec.type,
				...(spec.type === 'options' ? { noDataExpression: true } : {}),
				...(spec.options ? { options: spec.options } : {}),
				...(spec.typeOptions ? { typeOptions: spec.typeOptions } : {}),
				default: spec.default,
				displayOptions: { show },
				...(spec.description ? { description: spec.description } : {}),
				...(spec.placeholder ? { placeholder: spec.placeholder } : {}),
			});
		}
	}
	return values;
}

/** Reads the ordered steps from the collection and turns them into a pipeline. */
export function readPipelineSteps(
	ctx: IExecuteFunctions,
	itemIndex: number,
	fileId: string,
	namedInputs: Record<string, string> = {},
): Array<{ toolId: string; properties: IDataObject }> {
	const resolveInput = (value: string): string => {
		const token = value.trim().toLowerCase();
		if (token === 'input1') return namedInputs.input1 || fileId;

		if (token === 'input2' || token === 'input3') {
			const connected = namedInputs[token];
			if (!connected) {
				throw new NodeOperationError(
					ctx.getNode(),
					`Step input references ${token}, but that input connector is not connected`,
					{ itemIndex },
				);
			}
			return connected;
		}

		return value.trim();
	};
	const collection = ctx.getNodeParameter('steps', itemIndex, {}) as {
		step?: Array<Record<string, unknown>>;
	};
	const items = Array.isArray(collection?.step) ? collection.step : [];
	if (items.length === 0) {
		throw new NodeOperationError(
			ctx.getNode(),
			'Add at least one step',
			{ itemIndex, description: 'Use the "Add Step" button to configure the tool to run.' },
		);
	}

	return items.map((item, index) => {
		const toolId = String(item.tool ?? '');
		if (!toolId) {
			throw new NodeOperationError(ctx.getNode(), `Step ${index + 1} is missing its tool`, {
				itemIndex,
			});
		}

		const properties: IDataObject = {};
		const override = String(item.inputOverride ?? '').trim();

		if (index === 0) {
			const primary = override !== '' ? resolveInput(override) : fileId;
			if (!primary) {
				throw new NodeOperationError(
					ctx.getNode(),
					'No input file for step 0',
					{
						itemIndex,
						description:
							'Connect an Upload node (or another node that outputs file_id), or set an explicit file ID on step 0 Input.',
					},
				);
			}
			properties.input = primary;
		} else {
			properties.input = override !== '' ? resolveInput(override) : String(index - 1);
		}

		const specs = TOOL_FIELD_SPECS[toolId] ?? [];
		for (const spec of specs) {
			if ('kind' in spec) {
				const collection = item[spec.name] as
					| Record<string, Array<Record<string, unknown>>>
					| undefined;
				const entries = Array.isArray(collection?.[spec.itemKey])
					? collection![spec.itemKey]
					: [];
				const apiName = spec.apiName ?? spec.name;
				if (entries.length === 0) continue;

				if (spec.arrayOfPrimitives) {
					const valueField = spec.values[0]?.name ?? 'input';
					properties[apiName] = entries
						.map((entry) => String(entry[valueField] ?? '').trim())
						.filter((value) => value !== '');
					continue;
				}

				properties[apiName] = entries.map((entry) => {
					const mapped: IDataObject = {};
					for (const valueSpec of spec.values) {
						const rawValue = entry[valueSpec.name];
						const value = rawValue === undefined ? valueSpec.default ?? '' : rawValue;
						if (
							valueSpec.omitIfEmpty &&
							(value === '' || value === undefined || value === null)
						) {
							continue;
						}
						mapped[valueSpec.apiName ?? valueSpec.name] = value as IDataObject[string];
					}
					return mapped;
				});
				continue;
			}

			if (spec.conditions) {
				const conditionsMet = spec.conditions.every((condition) => {
					const dependency = specs.find(
						(candidate) => !('kind' in candidate) && candidate.name === condition.field,
					) as ToolFieldSpec | undefined;
					const value = item[condition.field] ?? dependency?.default ?? '';
					return condition.values.includes(value as never);
				});
				if (!conditionsMet) continue;
			}

			const value = item[spec.name] ?? spec.default ?? '';
			if (spec.omitIfEmpty && (value === '' || value === undefined || value === null)) continue;
			properties[spec.apiName ?? spec.name] = value as IDataObject[string];
		}

		return { toolId, properties };
	});
}

export class Editkits implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'EditKits',
		name: 'editkits',
		icon: { light: 'file:editkits.png', dark: 'file:editkits.png' },
		group: ['output'],
		version: [1, 2, 3, 4, 5, 6],
		subtitle: '={{$parameter["resource"] + ": " + $parameter["operation"]}}',
		description:
			'AI media processing for video, image, audio and text. Upload a file, run one tool or a multi-step pipeline (captions, transcription, denoise, trim, crop, resize, compress, overlays, joins, background removal, upscale, animated text and more), wait for the job, and get the processed file URLs.',
		defaults: { name: 'EditKits' },
		usableAsTool: true,
		inputs: [
			NodeConnectionTypes.Main,
			NodeConnectionTypes.Main,
			NodeConnectionTypes.Main,
		],
		outputs: [NodeConnectionTypes.Main],
		credentials: CREDENTIALS,
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'File',
						value: 'file',
						description:
							'Upload media to EditKits and get download or preview URLs for stored files',
					},
					{
						name: 'Job',
						value: 'job',
						description:
							'Create AI processing jobs, check their status, and wait for finished output files',
					},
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
						description:
							'Upload binary video, image or audio, wait until EditKits commits it, and return a file ID for later jobs',
					},
					{
						name: 'Get Preview URL',
						value: 'preview',
						action: 'Get a preview URL for a file',
						description:
							'Get a temporary download or preview URL for an uploaded or processed file',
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
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['file'], operation: ['upload'] } },
				options: [
					{
						displayName: 'File Name Override',
						name: 'fileName',
						type: 'string',
						default: '',
						placeholder: 'video.mp4',
						description:
							'Optional. The file type is detected from the content and MIME type; set this only to force a specific name or extension.',
					},
				],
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
						description:
							'Run one tool or a pipeline of several tools on a file and return a job ID for status and results',
					},
					{
						name: 'Get Status',
						value: 'getStatus',
						action: 'Get the status of a job',
						description:
							'Check a job once and return PENDING, IN_PROGRESS, COMPLETED or FAILED, with progress and output file IDs',
					},
					{
						name: 'Wait for Completion',
						value: 'wait',
						action: 'Wait until a job and its output files are ready',
						description:
							'Poll every 3 seconds for up to 1 hour, wait up to 5 minutes for the output files to commit, and return the output URLs',
					},
				],
				default: 'create',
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
				displayName:
					'Steps run in order. The first step is step 0, the second is step 1, and so on. Each step output is available by its 0-based index. A step input can be a file from an Upload node (the incoming file_id, any file ID, or input2/input3 from the extra connections) or the output of an earlier step by index. Leave a step Input empty to use the incoming file for step 0, or the previous step output for later steps.',
				name: 'stepsNotice',
				type: 'notice',
				default: '',
				displayOptions: { show: { resource: ['job'], operation: ['create'] } },
			},
			{
				displayName: 'Steps',
				name: 'steps',
				type: 'fixedCollection',
				typeOptions: {
					multipleValues: true,
					// n8n numbers collection items starting at 1 by default. This
					// template uses the item's 0-based index instead, so the first
					// step is shown as "Step 0".
					fixedCollection: { itemTitle: '=Step {{ $collection.item.index }}' },
				},
				placeholder: 'Add Step',
				default: { step: [{ tool: 'VIDEO_CAPTION' }] },
				displayOptions: { show: { resource: ['job'], operation: ['create'] } },
				description: 'Tools run in order. The first step is step 0, each step feeding the next.',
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
								default: 'VIDEO_CAPTION',
								description: 'The EditKits tool for this step',
							},
							{
								displayName: 'Input (File ID or Step Index)',
								name: 'inputOverride',
								type: 'string',
								default: '',
								placeholder: '{{ $json.file_id }}',
								description:
									'Optional. Use a file ID, input2 or input3 for the extra connections, or the 0-based index of an earlier step. Leave empty for step 0 to use the incoming item file_id, or for later steps to use the previous step output.',
							},
							...buildToolFieldValues(),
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

					const additionalFields = this.getNodeParameter(
						'additionalFields',
						itemIndex,
						{},
					) as { fileName?: string };
					const overrideName = String(additionalFields.fileName ?? '').trim();

					const upstreamName = String(binary.fileName ?? '').trim();
					const mimeType = String(binary.mimeType ?? '')
						.toLowerCase()
						.split(';')[0]
						.trim();
					const detectedExtension = sniffExtension(buffer) ?? MIME_EXTENSIONS[mimeType] ?? null;

					let fileName: string;
					if (overrideName) {
						fileName = sanitizeFileName(overrideName);
					} else if (detectedExtension) {
						fileName = withExtension(upstreamName || 'upload', detectedExtension);
					} else if (/\.[A-Za-z0-9]{1,8}$/.test(upstreamName)) {
						fileName = sanitizeFileName(upstreamName);
					} else {
						throw new NodeOperationError(
							this.getNode(),
							'Could not determine the file type for this upload',
							{
								itemIndex,
								description:
									'The binary data has no recognisable signature, MIME type or file name. Set "File Name Override" under Additional Fields with an extension, for example clip.mp4.',
							},
						);
					}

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

					await uploadToPresignedUrl(this, presign.url as string, buffer);

					// The upload only stores bytes. Wait for the analysis to finish so
					// downstream operations can rely on a committed file. Polling is
					// fixed at 3 seconds with a 5 minute commit timeout.
					let fileStatus: IDataObject;
					try {
						fileStatus = await pollFileStatus(
							async () =>
								apiRequest({
									method: 'GET',
									url: '/api/v1/b/file/status',
									qs: { file_id: presign.file_id },
								}),
							{ maxWaitSeconds: FILE_COMMIT_MAX_WAIT_SECONDS },
						);
					} catch (statusError) {
						const statusInfo = statusError as Error & { fileStatus?: string };
						throw new NodeOperationError(this.getNode(), statusInfo.message, {
							itemIndex,
							description: `File ${presign.file_id} finished with status ${statusInfo.fileStatus ?? 'unknown'}.`,
						});
					}

					returnData.push({
						json: {
							...fileStatus,
							file_id: presign.file_id,
							status: String(fileStatus.status ?? 'COMMITTED').toUpperCase(),
							content_length: buffer.length,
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
					const primaryFileId = String(
						(items[itemIndex]?.json as IDataObject | undefined)?.file_id ?? '',
					).trim();
					const outputQuality = this.getNodeParameter('outputQuality', itemIndex) as string;
					const jobName = this.getNodeParameter('jobName', itemIndex, '') as string;
					// Extra connected inputs are optional file sources. Each connector can
					// carry items from a separate Upload node; use the first item's file.
					const namedInputs: Record<string, string> = { input1: primaryFileId };
					for (let inputIndex = 1; inputIndex <= 2; inputIndex++) {
						try {
							const inputItems = this.getInputData(inputIndex);
							const firstFileId = inputItems?.[0]?.json?.file_id;
							if (firstFileId) {
								namedInputs[`input${inputIndex + 1}`] = String(firstFileId);
							}
						} catch {
							// The connector is not wired: nothing to collect.
						}
					}

					const pipeline: IDataObject[] = readPipelineSteps(
						this,
						itemIndex,
						primaryFileId,
						namedInputs,
					).map((step) => ({ tool_id: step.toolId, properties: step.properties }));

					if (pipeline.length > 1) {
						const exclusive = pipeline
							.map((pipelineStep) => pipelineStep.tool_id as string)
							.find((pipelineTool) => EXCLUSIVE_TOOLS.has(pipelineTool));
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
							file_id: primaryFileId,
							steps: pipeline.length,
							tool_indexes: pipeline.map((_, index) => index),
							tools: pipeline.map((pipelineStep) => pipelineStep.tool_id as string),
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
					const deadline = Date.now() + JOB_MAX_WAIT_MS;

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
							throw new NodeOperationError(this.getNode(), `EditKits job ${jobId} failed`, {
								itemIndex,
								description:
									'The job failed on the EditKits side. Check the job in the EditKits dashboard for details.',
							});
						}
						if (Date.now() >= deadline) {
							throw new NodeOperationError(
								this.getNode(),
								`EditKits job ${jobId} did not finish within 1 hour`,
								{
									itemIndex,
									description: `Last status: ${status}. The job may still complete; check it later with "Get Status".`,
								},
							);
						}
						await sleep(POLL_INTERVAL_MS);
					}

					// The job is complete, but its output files are committed
					// asynchronously. Wait for each file, then resolve a preview URL.
					const rawOutputIds = last.output_file_ids;
					const outputFileIds = (
						Array.isArray(rawOutputIds)
							? rawOutputIds
							: typeof rawOutputIds === 'string' && rawOutputIds !== ''
								? [rawOutputIds]
								: []
					)
						.map((value) => String(value))
						.filter((value) => value !== '');

					if (outputFileIds.length === 0) {
						throw new NodeOperationError(
							this.getNode(),
							`EditKits job ${jobId} completed without output files`,
							{ itemIndex },
						);
					}

					const outputFiles: Array<{ file_id: string; url: string; status: string }> = [];
					for (const outputFileId of outputFileIds) {
						let fileStatus: IDataObject;
						try {
							fileStatus = await pollFileStatus(
								async () =>
									apiRequest({
										method: 'GET',
										url: '/api/v1/b/file/status',
										qs: { file_id: outputFileId },
									}),
								{ maxWaitSeconds: FILE_COMMIT_MAX_WAIT_SECONDS },
							);
						} catch (statusError) {
							const statusInfo = statusError as Error & { fileStatus?: string };
							throw new NodeOperationError(
								this.getNode(),
								`Output file ${outputFileId} was not ready after job ${jobId} completed`,
								{
									itemIndex,
									description: `Last file status: ${statusInfo.fileStatus ?? 'unknown'}.`,
								},
							);
						}

						const preview = await apiRequest({
							method: 'GET',
							url: '/api/v1/b/file/preview',
							qs: { file_id: outputFileId },
						});
						if (!preview.url) {
							throw new NodeOperationError(
								this.getNode(),
								`EditKits did not return a preview URL for output file ${outputFileId}`,
								{ itemIndex },
							);
						}

						outputFiles.push({
							file_id: outputFileId,
							url: String(preview.url),
							status: String(fileStatus.status ?? 'COMMITTED').toUpperCase(),
						});
					}

					returnData.push({
						json: {
							...last,
							job_id: jobId,
							output_urls: outputFiles.map((file) => file.url),
							output_url: outputFiles[0]?.url ?? '',
							output_files: outputFiles,
						},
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
				throw new NodeOperationError(this.getNode(), error as unknown as JsonObject, { itemIndex });
			}
		}

		return [returnData];
	}
}

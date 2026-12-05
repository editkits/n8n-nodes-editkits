# n8n-nodes-editkits

[n8n](https://n8n.io/) community node for **EditKits**: AI media processing for video, image, audio and text. Upload a file, run one of 33 tools or a multi-step pipeline (captions, transcription, denoise, trim, crop, resize, compress, overlays, joins, background removal, upscale, animated text and more), then use the processed file URLs in the rest of your workflow.

## Installation

**Self-hosted n8n** (community nodes require self-hosting; unverified nodes also need `N8N_UNVERIFIED_PACKAGES_ENABLED=true`):

1. Go to **Settings → Community Nodes → Install**
2. Enter `n8n-nodes-editkits` and confirm
3. The **EditKits** node appears in the node panel

Or install from the command line inside your n8n data directory:

```bash
cd ~/.n8n/nodes && npm install n8n-nodes-editkits
```

## Credentials

Create an **EditKits API** credential with:

| Field | Value |
| --- | --- |
| **API ID** | Your API ID (UUID) |
| **API Key** | Your API key |
| **Base URL** | `https://api.editkits.com` (default; only change for testing) |

Both values are on your EditKits account page under Account: <https://www.editkits.com>

> **API access requires a paid EditKits plan.** Requests from free accounts are rejected.

## Operations

### File

- **Upload**: takes the binary data of an item (video/image/audio), uploads it via a presigned URL, waits up to 5 minutes for the file to commit, and returns `file_id`
- **Get Preview URL**: returns a preview/download `url` for an uploaded or processed file

### Job

- **Create**: runs one tool on a file and returns `job_id`
- **Get Status**: returns the current status (`PENDING`, `IN_PROGRESS`, `COMPLETED`, `FAILED`), progress, credits and `output_file_ids`
- **Wait for Completion**: polls every 3 seconds for up to 1 hour, waits up to 5 minutes for every output file to commit, and returns `output_urls` (one URL per output file) together with the job status

### Tools

Every tool in the API catalogue has a field editor:

- **Video**: caption, transcribe, denoise, trim, crop, resize, compress, speed, FPS, reverse, loop, rotate, extract audio, convert to GIF, extract frames, overlay image, overlay video, join, color canvas
- **Text**: animated text with text layers (31 fonts, 30 entrance and 18 exit animations, position, colors, outline, shadow, background)
- **Image**: resize, crop, rotate, compress, transparency, overlay, color canvas, remove background, upscale
- **Audio**: trim, join, compress, denoise

`VIDEO_REVERSE` and `VIDEO_EXTRACT_AUDIO` take no parameters beyond the input file.

### Multiple files and chaining tools (pipeline)

The node has three input connectors, so you can wire up to three **Upload** nodes into one job (for example a video plus an overlay image, or several clips for a join). Extra connectors are optional; with one connection the node behaves as a single-file job.

One job can also run several tools in sequence, exactly like the API's `pipeline` array. Add steps with the **Add Step** button; each step shows the full field editor for its tool (dropdowns, numbers, colors).

Each step's input can be either:
- a **file**: the incoming item `file_id` (the default for step 0), any file ID, or `input2` / `input3` to use a file from the extra connectors, or
- the **output of an earlier step**, referenced by its 0-based index (the first step is step 0, the second is step 1, and so on)

Leave a step's **Input** empty to use the incoming file for step 0, or the previous step output for later steps.

`VIDEO_DENOISE`, `VIDEO_FPS_CHANGE` and `AUDIO_DENOISE` must run as single-tool jobs and cannot be part of a pipeline.

## Example workflow

```
Webhook / Google Drive trigger
  → EditKits: File → Upload            (returns file_id)
  → EditKits: Job → Create             (VIDEO_CAPTION, your styling)
  → EditKits: Job → Wait for Completion (returns output_urls, one per output file)
  → Slack / Drive / S3 ...
```

## Notes and limitations

- Multi-input tools (for example video plus image overlay, or joining several clips) are configured with their own file fields, using file IDs or the extra input connections.
- Processing is asynchronous: **Wait for Completion** polls every 3 seconds, waits up to 1 hour for the job, and up to 5 minutes for every output file to commit before returning `output_urls`. These polling and timeout values are fixed.
- Jobs can take longer than n8n's default execution timeout for large files, so raise the workflow timeout or split upload, processing and fetch into separate workflows for big media.
- Concurrency and output-quality limits depend on your EditKits plan.

## Development

```bash
npm install
npm run dev        # starts a local n8n with this node loaded
npm run lint
npm run build
```

## Resources

- [EditKits API documentation](https://github.com/editkits/n8n-nodes-editkits#readme)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)

## License

[MIT](LICENSE.md)

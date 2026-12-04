# n8n-nodes-editkits

[n8n](https://n8n.io/) community node for **EditKits**: AI media processing. Upload a video, image or audio file, run one of 30+ tools (captions, denoise, transcribe, trim, resize, compress, GIF, and more), and use the result in the rest of your workflow.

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

- **Upload**: takes the binary data of an item (video/image/audio), uploads it via a presigned URL, and returns `file_id`
- **Get Preview URL**: returns a preview/download `url` for an uploaded or processed file

### Job

- **Create**: runs one tool on a file and returns `job_id`
- **Get Status**: returns the current status (`PENDING`, `IN_PROGRESS`, `COMPLETED`, `FAILED`), progress, credits and `output_file_ids`
- **Wait for Completion**: polls until the job completes (configurable interval + timeout), so you can chain straight into preview/download

### Tools with dedicated fields

`VIDEO_CAPTION` (autogenerate or upload captions, 9 presets, 25 fonts, colors, position, width), `TRANSCRIBE` (transcribe/translate, JSON/SRT/VTT), `VIDEO_DENOISE` (low/medium/high), `VIDEO_TRIM`, `VIDEO_COMPRESS`, `VIDEO_RESIZE`, `VIDEO_SPEED`, `VIDEO_FPS_CHANGE`, `VIDEO_CONVERT_TO_GIF`.

Every other tool from the API's 33-tool catalogue is available in the **Tool** dropdown and configurable through **Parameters (JSON)** (merged over the dedicated fields).

### Chaining multiple tools (pipeline)

One job can run several tools in sequence, exactly like the API's `pipeline` array:

1. Set **Pipeline Mode** to **Multiple Tools (Pipeline)**
2. The tool fields above configure **step 1** (for example: captions)
3. Under **Additional Steps**, add as many steps as you need, each with its own tool and JSON parameters

Inputs chain automatically: step 1 receives the uploaded file, step 2 receives the output of step 1, and so on. To take input from somewhere else, set the step's **Input (File ID or Step Index)**: a file ID, or a 0-based index of an earlier step.

`VIDEO_DENOISE`, `VIDEO_FPS_CHANGE` and `AUDIO_DENOISE` must run as single-tool jobs and cannot be part of a pipeline.

## Example workflow

```
Webhook / Google Drive trigger
  → EditKits: File → Upload            (returns file_id)
  → EditKits: Job → Create             (VIDEO_CAPTION, your styling)
  → EditKits: Job → Wait for Completion (returns output_file_ids)
  → EditKits: File → Get Preview URL   (file_id = last output file)
  → Slack / Drive / S3 ...
```

## Notes and limitations

- **Pipeline mode** in this version configures step 1 with the full field UI and the remaining steps with JSON parameters. The EditKits API also supports multi-input tools (for example video plus image overlay); set those extra inputs through a step's JSON parameters.
- Processing is asynchronous: use **Wait for Completion** (or the separate **Wait** node in n8n) before fetching results.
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

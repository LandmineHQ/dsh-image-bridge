# DSH Image Bridge

Connect text-only main models to image-capable vision models. The main model receives an image address and can explicitly call `inspect_image` with a question; uploads alone never trigger a vision request.

## Install and configure

In DSH, open **Plugins → Add plugin** and select this directory. Open **Image bridge** and edit the blueprint in its configuration section.

1. Configure at least one image-capable model in DSH.
2. Connect a text-only main model on the left to a vision model on the right by dragging between ports or selecting each port in turn.
3. Connect other main models as needed. Each main model has one route; multiple main models can share a vision model. Reconnecting replaces that main model's route.
4. Optionally set the output-token limit per vision model: use **Configure output tokens** on the model card. The card summary shows whether the limit is a custom value, the provider default, or the 4096 fallback.
5. Save the blueprint. Use **Disconnect** to remove a route.

The directory lists only models with confirmed modalities: text-only models on the left and image-capable models on the right. Models with unknown capabilities are not offered. Unavailable saved routes remain until explicitly disconnected. Older shared-route settings are read as blueprint connections; an obsolete shared token limit is ignored and cleared on the next save.

Each vision model has at most one output-token setting, shared by every main model connected to it. Leaving it unset uses the output limit configured for that model in its provider, and 4096 when the provider declares none. A provider limit that cannot be read is shown as unverified and falls back to 4096 until the directory refreshes.

## Inspect an image

The selected main model can call:

```json
{
  "file_path": "path/to/image.png",
  "question": "What does the chart's tallest bar represent?"
}
```

`file_path` also accepts an array of up to 8 paths, which are inspected together in one vision request:

```json
{
  "file_path": ["before.png", "after.png"],
  "question": "What changed between these two screenshots?"
}
```

Each call sends only the requested images and question to its connected vision provider; the rest of the conversation is not forwarded. Several images share one request and one answer, so comparing them costs less than one call per file. Additional requests may incur provider charges. The answer is returned as a tool result. Images are not inspected automatically. For a bridged model, `read_image` is answered with an `inspect_image` suggestion instead of image content: a recognized image path is refused before the native reader runs, while an ambiguous path such as an extensionless attachment object is read once and its image result is replaced by the same suggestion.

Sending an image with a bridged text-only main model is admitted: DSH would otherwise refuse the prompt because the route declares no image input. The provider still never receives image bytes, because DSH projects them to a placeholder for that route and the bridge announces the file address.

Images are resolved through the current session's file permissions or its owned attachment references and remain subject to DSH attachment format and size limits. The bridge stops waiting after cancellation, but a lower-level operation that cannot be cancelled may finish in the background. Disabling the bridge prevents new inspections; existing tool results remain in session history.

## Configuration tool

The `image_bridge_config` tool supports `catalog`, `get`, and `configure`. Configure with the latest `expectedRevision` from `get`; writes are atomic and stale revisions are rejected. `connections` is an array of `{ target: { provider, model }, vision: { provider, model } }`; an empty array disconnects every route. `visionTokenLimits` is an optional array of `{ vision: { provider, model }, maxTokens }` overrides, at most one per vision model. `timeoutMs` (1000–300000, default 120000) applies to every vision request.

The plugin uses DSH's configured model providers and attachment services. It does not read or store provider credentials itself.

## Development

Compatible with DSH `0.4.0-rc.1`. The package has no third-party runtime dependencies or install scripts. Run the pure tests with:

```sh
node --test --test-isolation=none test/bridge.test.js test/read-image.test.js test/routing.test.js test/state-boundaries.test.js
```

`test/dsh-runtime.cjs` and `test/dsh-boundaries.cjs` require the Node runtime and installation directory from a running DSH Desktop environment. They use synthetic providers and do not make paid model requests. See [the boundary review](BOUNDARY_REVIEW.md) for the latest integration coverage and verification limits.

`test/dsh-tools-registry.cjs` verifies per-Agent tool admission against the same environment, which is how DSH 0.3 and later decide whether a model can call `inspect_image`. The two scripts above predate that tool-registry and session-construction API and no longer run; their session-log assertions are kept as a reference for a port.

## License

MIT. See [LICENSE](LICENSE).


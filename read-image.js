import { imageAttachments, imageAddress, abortable, HANDLE_SOURCE } from './bridge.js'

/** Resolve an announced attachment address only against image blocks owned by this session. */
export async function loadInspectionImage(fs, attachments, workingDirectory, exec, accessOf, address = exec.arguments?.file_path) {
  if (typeof address !== 'string' || !address.trim()) throw new Error('file_path must be a non-empty string or an array of non-empty strings')
  exec.signal.throwIfAborted()
  const history = exec.agent.session.deriveMessages()
  const aliases = new Set(history.filter(message => message.source?.kind === HANDLE_SOURCE)
    .flatMap(message => Array.isArray(message.source.files) ? message.source.files : [])
    .filter(file => !address.startsWith('attachment:') && file?.path === address).map(file => file.attachmentId))
  const matches = imageAttachments(history).filter(image =>
    imageAddress(image, accessOf) === address || `attachment:${image.attachmentId}` === address || aliases.has(image.attachmentId))
  if (matches.length > 1) throw new Error('This image address matches multiple images. Use attachment:<attachmentId> for the intended image.')
  const ref = matches[0]
  if (ref) {
    const stored = await abortable(() => attachments.readImage(ref, exec.signal), exec.signal)
    exec.signal.throwIfAborted()
    return { path: address, attachment: stored.ref }
  }
  if (address.startsWith('attachment:')) throw new Error('This image attachment is not available in the current conversation.')
  return readLocalImage(fs, attachments, workingDirectory, exec, address)
}

/** Read through the caller's composed filesystem; never open host paths directly. */
export async function readLocalImage(fs, attachments, workingDirectory, exec, address = exec.arguments?.file_path) {
  const path = address
  if (typeof path !== 'string' || !path.trim()) throw new Error('invalid arguments: file_path must be a non-empty string or an array of non-empty strings')
  const signal = exec.signal
  signal.throwIfAborted()
  const cwd = await abortable(() => workingDirectory.ensure(exec.agent, signal), signal)
  const target = await abortable(() => fs.resolve(path, { cwd, signal }), signal)
  const info = await abortable(() => fs.stat(target, signal), signal)
  if (!info) throw new Error(`cannot read ${JSON.stringify(path)}: not found`)
  if (info.type !== 'file') throw new Error(`cannot read ${JSON.stringify(path)}: not a regular file`)
  const limit = Math.min(attachments.imageLimits.maxImageBytes, attachments.imageLimits.maxMessageImageBytes)
  if (info.size > limit) throw new Error('Image bridge: the image exceeds the attachment size limit.')
  const resolvedPath = fs.processPath(target)
  const filename = resolvedPath.split(/[\\/]/).at(-1)
  const ext = filename.includes('.') ? filename.slice(filename.lastIndexOf('.')).toLowerCase() : ''
  const declared = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' }[ext]
  if (ext && !declared) throw new Error('Image bridge: read_image accepts PNG, JPEG, WebP and GIF files.')
  const data = await abortable(() => fs.readBytes(target, signal, limit), signal)
  const matches = bytes => bytes.every((value, index) => data[index] === value)
  const signature = matches([137, 80, 78, 71, 13, 10, 26, 10]) ? 'image/png'
    : matches([255, 216, 255]) ? 'image/jpeg'
      : matches([71, 73, 70, 56, 55, 97]) || matches([71, 73, 70, 56, 57, 97]) ? 'image/gif'
        : matches([82, 73, 70, 70]) && [87, 69, 66, 80].every((value, index) => data[index + 8] === value) ? 'image/webp' : undefined
  const mediaType = declared ?? signature
  if (!mediaType || !attachments.imageLimits.mediaTypes.includes(mediaType)) throw new Error('Image bridge: unsupported image format.')
  signal.throwIfAborted()
  const attachment = await abortable(() => attachments.saveImage({ data, mediaType, name: filename }), signal)
  signal.throwIfAborted()
  return { path: resolvedPath, attachment, target, version: info.version }
}

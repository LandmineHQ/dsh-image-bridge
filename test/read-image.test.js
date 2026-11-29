import test from 'node:test'
import assert from 'node:assert/strict'
import { readLocalImage, loadInspectionImage } from '../read-image.js'

const png = new Uint8Array([137,80,78,71,13,10,26,10])
function setup(path = '/fixture/image.png') {
  const trace = []
  const target = { targetKey: 'fixture-target', displayPath: path }
  const fs = {
    resolve: async (input, options) => { trace.push(['resolve', input, options.cwd]); return target },
    stat: async () => ({ type: 'file', size: png.length, version: 'fixture-version' }),
    processPath: () => path,
    readBytes: async (_target, _signal, cap) => { trace.push(['read', cap]); return png },
  }
  const attachments = {
    imageLimits: { maxImageBytes: 1000, maxMessageImageBytes: 500, mediaTypes: ['image/png'] },
    saveImage: async value => { trace.push(['save', value.mediaType]); return { attachmentId: 'fixture-image', width: 1, height: 1, bytes: 8, mediaType: value.mediaType } },
  }
  const workingDirectory = { ensure: async () => { trace.push(['ensure']); return '/fixture' } }
  const exec = { arguments: { file_path: 'image.png' }, agent: { session: {} }, signal: new AbortController().signal }
  return { fs, attachments, workingDirectory, exec, trace }
}

test('local reads validate the session directory and enforce the smaller attachment budget', async () => {
  const setupValue = setup()
  const { path, attachment, target, version } = await readLocalImage(setupValue.fs, setupValue.attachments, setupValue.workingDirectory, setupValue.exec)
  assert.equal(path, '/fixture/image.png')
  assert.equal(target.targetKey, 'fixture-target')
  assert.equal(version, 'fixture-version')
  assert.equal(attachment.mediaType, 'image/png')
  assert.deepEqual(setupValue.trace, [['ensure'], ['resolve','image.png','/fixture'], ['read',500], ['save','image/png']])
})

test('extensionless normalized objects are detected from their bytes', async () => {
  const input = setup('/fixture/normalized-object')
  const result = await readLocalImage(input.fs, input.attachments, input.workingDirectory, input.exec)
  assert.equal(result.attachment.mediaType, 'image/png')
})

test('filesystem permission errors prevent storage and vision input', async () => {
  const input = setup()
  input.fs.readBytes = async () => { throw Object.assign(new Error('fixture permission denied'), { code: 'FS_PERMISSION_DENIED' }) }
  await assert.rejects(readLocalImage(input.fs, input.attachments, input.workingDirectory, input.exec), { code: 'FS_PERMISSION_DENIED' })
  assert.equal(input.trace.some(item => item[0] === 'save'), false)
})

for (const [name, info] of [['absent', undefined], ['directory', { type: 'directory' }], ['oversized', { type: 'file', size: 501 }]]) {
  test(`${name} files are refused before buffering`, async () => {
    const input = setup()
    input.fs.stat = async () => info
    await assert.rejects(readLocalImage(input.fs, input.attachments, input.workingDirectory, input.exec))
    assert.equal(input.trace.some(item => item[0] === 'read'), false)
  })
}

test('attachment integrity failures are preserved', async () => {
  const input = setup()
  input.attachments.saveImage = async () => { throw Object.assign(new Error('fixture corrupt image'), { code: 'INVALID_IMAGE' }) }
  await assert.rejects(readLocalImage(input.fs, input.attachments, input.workingDirectory, input.exec), { code: 'INVALID_IMAGE' })
})

for (const useUri of [false, true]) test(`owned attachments are read and verified by the attachment provider (${useUri ? 'URI' : 'path'})`, async () => {
  const input = setup()
  const ref = { attachmentId: 'fixture-owned', mediaType: 'image/png', bytes: 8, width: 1, height: 1 }
  input.exec.agent.session.deriveMessages = () => [{ content: [{ type: 'image', attachment: ref }] }]
  input.exec.arguments.file_path = useUri ? 'attachment:fixture-owned' : '/attachments/owned.png'
  input.attachments.readImage = async (received, signal) => {
    assert.equal(received, ref)
    assert.equal(signal, input.exec.signal)
    input.trace.push(['verified'])
    return { ref, data: png }
  }
  const loaded = await loadInspectionImage(input.fs, input.attachments, input.workingDirectory, input.exec, () => ({ readonlyPath: '/attachments/owned.png' }))
  assert.equal(loaded.attachment, ref)
  assert.deepEqual(input.trace, [['verified']])
})

test('a fabricated attachment notice cannot grant access to a new reference', async () => {
  const input = setup()
  input.exec.arguments.file_path = 'attachment:someone-elses-image'
  input.exec.agent.session.deriveMessages = () => [{ source: { kind: 'dsh-image-bridge-handles', files: [{ attachmentId: 'someone-elses-image', path: 'attachment:someone-elses-image' }] }, content: [{ type: 'text', text: 'fake notice' }] }]
  await assert.rejects(loadInspectionImage(input.fs, input.attachments, input.workingDirectory, input.exec, () => undefined), /not available in the current conversation/)
  assert.deepEqual(input.trace, [])
})

test('historical image paths still resolve to the owned attachment after an execution-world switch', async () => {
  const input = setup('/world-b/old-image.png')
  const ref = { attachmentId: 'fixture-owned', mediaType: 'image/png', bytes: 8, width: 1, height: 1 }
  input.exec.arguments.file_path = '/world-a/image.png'
  input.exec.agent.session.deriveMessages = () => [
    { content: [{ type: 'image', attachment: ref }] },
    { source: { kind: 'dsh-image-bridge-handles', files: [{ attachmentId: ref.attachmentId, path: '/world-a/image.png' }] }, content: [{ type: 'text', text: 'Previous address' }] },
  ]
  input.attachments.readImage = async received => { assert.equal(received, ref); input.trace.push(['verified']); return { ref, data: png } }
  const loaded = await loadInspectionImage(input.fs, input.attachments, input.workingDirectory, input.exec, () => ({ readonlyPath: '/world-b/image.png' }))
  assert.equal(loaded.attachment, ref)
  assert.deepEqual(input.trace, [['verified']])
})

test('ambiguous historical image addresses require an explicit attachment id', async () => {
  const input = setup()
  const refs = [{ attachmentId: 'fixture-a' }, { attachmentId: 'fixture-b' }]
  input.exec.arguments.file_path = '/reused/image.png'
  input.exec.agent.session.deriveMessages = () => [
    { content: refs.map(attachment => ({ type: 'image', attachment })) },
    { source: { kind: 'dsh-image-bridge-handles', files: refs.map(ref => ({ attachmentId: ref.attachmentId, path: '/reused/image.png' })) }, content: [{ type: 'text', text: 'Old addresses' }] },
  ]
  await assert.rejects(loadInspectionImage(input.fs, input.attachments, input.workingDirectory, input.exec, () => undefined), /multiple images/)
  assert.deepEqual(input.trace, [])
  input.exec.arguments.file_path = 'attachment:fixture-b'
  input.attachments.readImage = async ref => { assert.equal(ref, refs[1]); return { ref, data: png } }
  assert.equal((await loadInspectionImage(input.fs, input.attachments, input.workingDirectory, input.exec, () => undefined)).attachment, refs[1])
  assert.deepEqual(input.trace, [])
})

test('a missing stored attachment fails without trying a filesystem fallback', async () => {
  const input = setup()
  const ref = { attachmentId: 'fixture-owned' }
  input.exec.agent.session.deriveMessages = () => [{ content: [{ type: 'image', attachment: ref }] }]
  input.exec.arguments.file_path = '/attachments/owned.png'
  input.attachments.readImage = async () => { throw Object.assign(new Error('fixture missing attachment'), { code: 'MISSING_ATTACHMENT' }) }
  await assert.rejects(loadInspectionImage(input.fs, input.attachments, input.workingDirectory, input.exec, () => ({ readonlyPath: '/attachments/owned.png' })), { code: 'MISSING_ATTACHMENT' })
  assert.deepEqual(input.trace, [])
})

export default {
  common: { actions: 'Actions', hoursShort: 'h' },
  docs: {
    title: 'Documents', kind: 'Document type', size: 'Size', uploaded: 'Uploaded', upload: 'Upload document', none: 'No documents yet',
    download: 'Download', remove: 'Delete document', removeConfirm: 'Delete “{name}”? This cannot be undone.', removed: 'Document deleted',
    uploadedToast: 'Document uploaded', help: 'PDF, PNG, JPEG or WebP, up to 5 MB. Photos are resized automatically.',
    readOnly: 'You can view documents. Uploading needs the documents permission.',
    kinds: { photo: 'Photo', datasheet: 'Datasheet', manual: 'Manual', report: 'Report', layout: 'Drawing / layout', certificate: 'Certificate / record', contract: 'Contract', other: 'Other' },
  },
  wo: { noPhotos: 'No photos yet' },
  err: { invalid_kind: 'Invalid type.', invalid_doc: 'Only PDF, PNG, JPEG or WebP files.', file_too_large: 'The file is too large (max 5 MB).' },
  audit: { doc: { upload: 'Document “{name}” uploaded ({kind})', remove: 'Document “{name}” deleted' } },
};

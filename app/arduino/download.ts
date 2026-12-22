export function download(data: BlobPart, filename: string) {
  const url = URL.createObjectURL(
    new Blob([data], {
      type: filename.endsWith(".bin") ? "application/octet-stream" : "text/plain;charset=utf-8",
    }),
  )
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

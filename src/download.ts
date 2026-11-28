/** Hands the browser a text file to save, as if the user had clicked a download link. */
export function downloadText(fileName: string, text: string, type = "application/json"): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Freed after the browser has had a moment to start the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

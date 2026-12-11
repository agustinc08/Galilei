type UploadIssue = { name: string; status: string; reason: string };

// Build a local plain-text report; no network request or server-side persistence.
export function downloadUploadIssues(issues: UploadIssue[]) {
  if (!issues.length) return;
  const text = [
    "Galilei — Archivos pendientes de revisión",
    "Este informe puede contener nombres de documentos privados. Guardalo únicamente en un lugar autorizado.",
    "",
    ...issues.map((issue) => `${issue.status}: ${issue.name}\nMotivo: ${issue.reason}\n`),
  ].join("\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "galilei-archivos-pendientes.txt";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function sourceFileError(file: Pick<File, "name" | "size">, maxBytes: number) {
  if (!/\.s$/i.test(file.name)) return "Solo se aceptan archivos con extensión .s.";
  if (file.name.length > 120) return "El nombre del archivo supera los 120 caracteres.";
  if (!file.size) return "El archivo está vacío.";
  if (file.size > maxBytes) return "El archivo supera el tamaño máximo permitido.";
  return "";
}

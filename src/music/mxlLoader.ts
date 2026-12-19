import JSZip from 'jszip';

/**
 * Extracts the primary MusicXML document from a compressed `.mxl` archive.
 * Reads `META-INF/container.xml` first per the MusicXML specification,
 * then falls back to the first `.musicxml` or `.xml` file outside `META-INF/`.
 */
export async function extractMusicXmlFromMxl(buffer: ArrayBuffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);

  const containerFile = zip.file('META-INF/container.xml');
  if (containerFile) {
    const containerXml = await containerFile.async('text');
    const parser = new DOMParser();
    const doc = parser.parseFromString(containerXml, 'application/xml');
    const rootfile = doc.querySelector('rootfile[full-path]');
    const fullPath = rootfile?.getAttribute('full-path');
    if (fullPath) {
      const target = zip.file(fullPath);
      if (target) {
        return target.async('text');
      }
    }
  }

  const candidate = Object.values(zip.files).find(
    (entry) =>
      !entry.dir &&
      !entry.name.toLowerCase().startsWith('meta-inf/') &&
      (entry.name.toLowerCase().endsWith('.musicxml') ||
        entry.name.toLowerCase().endsWith('.xml')),
  );

  if (!candidate) {
    throw new Error('No se encontró ningún archivo MusicXML dentro del .mxl');
  }

  return candidate.async('text');
}

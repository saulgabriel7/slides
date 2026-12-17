import QRCode from 'qrcode';

/** QR Code como SVG, gerado localmente (sem rede). */
export function renderQrSvg(text: string): Promise<string> {
  return QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
}

/** The extension's icon: a bridge. Also the icon of every Provider it offers, since wallets send none. */
export const ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">' +
  '<rect width="128" height="128" rx="24" fill="#1f3a5f"/>' +
  '<path d="M22 86V62a42 42 0 0 1 84 0v24H92V62a28 28 0 0 0-56 0v24z" fill="#fff"/>' +
  '<rect x="14" y="86" width="100" height="14" rx="4" fill="#f7931a"/>' +
  "</svg>";

export const ICON = `data:image/svg+xml,${encodeURIComponent(ICON_SVG)}`;

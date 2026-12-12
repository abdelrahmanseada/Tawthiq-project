import { NextResponse } from "next/server";
import sharp from "sharp";

export const dynamic = "force-dynamic";

function mark(size: number): Buffer {
  // Same badge mark as components/LogoMark.tsx, cropped to the tile edge for favicons.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="4 4 56 56">
    <defs>
      <linearGradient id="bg" x1="8" y1="6" x2="58" y2="60" gradientUnits="userSpaceOnUse">
        <stop stop-color="#12857C"/>
        <stop offset=".55" stop-color="#0F6B63"/>
        <stop offset="1" stop-color="#0A403C"/>
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="56" height="56" rx="17" fill="url(#bg)"/>
    <rect x="13" y="15" width="38" height="34" rx="5" fill="#F8FAF9"/>
    <circle cx="24" cy="27" r="5.2" fill="#0F766E"/>
    <path d="M17.4 39.2c1.5-4.2 4.1-6 6.6-6s5.1 1.8 6.6 6" fill="#0F766E"/>
    <rect x="34" y="24" width="11" height="2.8" rx="1.4" fill="#0F766E"/>
    <rect x="34" y="30" width="8" height="2.8" rx="1.4" fill="#2DD4BF"/>
    <circle cx="48" cy="46.5" r="9.2" fill="#99F6E4" stroke="#F8FAF9" stroke-width="2.6"/>
    <path d="M43.5 46.7 46.6 49.7 52.4 43.1" fill="none" stroke="#0B4A45" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
  return Buffer.from(svg);
}

export async function GET(request: Request) {
  const requested = Number(new URL(request.url).searchParams.get("size") ?? "64");
  const size = [16, 32, 48, 180, 192, 512].includes(requested) ? requested : 64;
  const image = await sharp(mark(size)).resize(size, size).png().toBuffer();
  return new NextResponse(new Uint8Array(image), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=300, must-revalidate" },
  });
}

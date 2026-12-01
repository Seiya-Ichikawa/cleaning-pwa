import { ImageResponse } from "next/og";

const icons = [
  { id: "192", width: 192, height: 192 },
  { id: "512", width: 512, height: 512 },
] as const;

export function generateImageMetadata() {
  return icons.map(({ id, width, height }) => ({
    id,
    size: { width, height },
    contentType: "image/png",
  }));
}

export default async function Icon({ id }: { id: Promise<string> }) {
  const iconId = await id;
  const size = icons.find((icon) => icon.id === iconId) ?? icons[1];
  const inner = Math.round(size.width * (280 / 512));
  const border = Math.max(2, Math.round(size.width * (28 / 512)));

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#115e59",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: inner,
            height: inner,
            borderRadius: inner / 2,
            border: `${border}px solid white`,
            display: "flex",
            alignItems: "flex-end",
            overflow: "hidden",
          }}
        >
          <div style={{ width: "100%", height: "58%", background: "white" }} />
        </div>
      </div>
    ),
    { width: size.width, height: size.height },
  );
}

/** 화면에 보이는 크기에 맞춰 줄여 둔 파일이라 이미지 최적화를 거치지 않는다. */
export function Logo({ height = 44, alt = '' }: { height?: number; alt?: string }) {
  const width = Math.round((height * 193) / 256);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo.webp" alt={alt} width={width} height={height} />;
}

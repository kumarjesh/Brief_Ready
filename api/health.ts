interface ApiResponseLike {
  status: (code: number) => ApiResponseLike;
  json: (body: unknown) => void;
}

export default function handler(_req: unknown, res: ApiResponseLike) {
  res.status(200).json({ status: "ok", runtime: "vercel" });
}

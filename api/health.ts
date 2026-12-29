interface ApiResponseLike {
  status: (code: number) => ApiResponseLike;
  json: (body: unknown) => void;
}

function hasEnv(name: string): boolean {
  const val = (process.env[name] || "").trim().replace(/^["']|["']$/g, "");
  return val.length > 0 && val !== "MY_GEMINI_API_KEY";
}

export default function handler(_req: unknown, res: ApiResponseLike) {
  res.status(200).json({
    status: "ok",
    runtime: "vercel",
    hasGeminiKey: hasEnv("GEMINI_API_KEY"),
    hasGoogleKey: hasEnv("GOOGLE_API_KEY"),
  });
}

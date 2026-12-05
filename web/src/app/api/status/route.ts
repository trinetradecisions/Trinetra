import { activeProvider, currentModels } from "@/lib/llm";

export async function GET() {
  return Response.json({ provider: activeProvider(), models: currentModels() });
}

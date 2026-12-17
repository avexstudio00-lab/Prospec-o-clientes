import { NextResponse, type NextRequest } from "next/server";

/**
 * Proteção simples: se APP_PASSWORD estiver definida, o app pede usuário/senha (Basic Auth).
 * Importante para ninguém usar sua chave do Google (que é paga) pelo seu link público.
 */
export function middleware(req: NextRequest) {
  const pass = process.env.APP_PASSWORD;
  if (!pass) return NextResponse.next();
  // a extensão do WhatsApp usa token próprio (checado na rota)
  if (req.nextUrl.pathname.startsWith("/api/whatsapp")) return NextResponse.next();

  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Basic ")) {
    const [, pwd] = atob(auth.slice(6)).split(":");
    if (pwd === pass) return NextResponse.next();
  }
  return new NextResponse("Acesso restrito", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Avex Leads"' },
  });
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };

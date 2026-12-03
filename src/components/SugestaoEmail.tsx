// "Você quis dizer fulano@gmail.com?" (regra única de e-mail da modoPAG, src/lib/email-validacao.ts).
// Um toque troca o e-mail; NUNCA bloqueia: quem não tocar segue com o que digitou. A região aria-live
// existe sempre, para o leitor de tela anunciar quando a oferta aparece.
import { sugerirEmail, textoSugestaoEmail } from '@/lib/email-validacao';
import type { CSSProperties } from 'react';

export default function SugestaoEmail({ email, visivel, onAceitar, className, style, botaoStyle }: {
  email: string;
  visivel: boolean;
  onAceitar: (certo: string) => void;
  className?: string;
  style?: CSSProperties;
  botaoStyle?: CSSProperties;
}) {
  const sugerido = visivel ? sugerirEmail(email) : null;
  return (
    <div aria-live="polite" className={className} style={style}>
      {sugerido && (
        <button type="button" onClick={() => onAceitar(sugerido)} className="underline decoration-dotted underline-offset-2 text-left" style={botaoStyle}>
          {textoSugestaoEmail(sugerido)}
        </button>
      )}
    </div>
  );
}

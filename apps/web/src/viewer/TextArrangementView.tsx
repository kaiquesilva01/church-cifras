/** Arranjo de texto (#214) na tela: a cifra como está gravada, linha a linha, em HTML (D11). */
export function TextArrangementView({ text, title }: { text: string; title: string }) {
  return (
    <pre className="text-arrangement" role="region" aria-label={`Cifra de ${title}`} tabIndex={0}>
      {text}
    </pre>
  );
}

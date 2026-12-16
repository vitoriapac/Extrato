// Página de descadastro: pede confirmação antes de chamar a função (antivírus abrem links sozinhos).
(function () {
  const ENDPOINT = 'https://fdpjoixkwnewwmnmjcdg.supabase.co/functions/v1/email-unsubscribe';
  /** @type {Record<string, string>} */
  const LIST_LABELS = {
    engagement: 'os e-mails de acompanhamento',
    digest: 'o resumo semanal',
    reviews: 'o lembrete diário de revisões',
  };
  const params = new URLSearchParams(window.location.search);
  const u = params.get('u') || '';
  const l = params.get('l') || '';
  const t = params.get('t') || '';
  const button = /** @type {HTMLButtonElement | null} */ (document.getElementById('unsub-confirm'));
  const message = document.getElementById('unsub-message');
  const status = document.getElementById('unsub-status');
  const label = LIST_LABELS[l];
  if (!button || !message || !status) return;

  if (!u || !t || !label) {
    message.textContent =
      'Este link de descadastro está incompleto. Você pode desligar os e-mails em Minha conta.';
    button.hidden = true;
    return;
  }
  message.textContent =
    'Confirme para parar de receber ' +
    label +
    '. Avisos de pagamento e da sua conta continuam chegando.';

  button.addEventListener('click', () => {
    button.disabled = true;
    status.textContent = 'Descadastrando…';
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ u, l, t }),
    })
      .then(response => {
        if (!response.ok) throw new Error('http ' + response.status);
        button.hidden = true;
        status.textContent =
          'Pronto: você não vai mais receber ' + label + '. Dá para ligar de novo em Minha conta.';
      })
      .catch(() => {
        button.disabled = false;
        status.textContent =
          'Não foi possível descadastrar agora. Tente de novo ou desligue em Minha conta.';
      });
  });
})();

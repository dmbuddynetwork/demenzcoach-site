// Wer steht dahinter: Debby Frey (Gründerin, Altenpflegerin). Daniel hat das am 28. Nov 2026 freigegeben.
// Echte Fotos von Debby (assets/debby/), kein KI-Gesicht. Text aus Debbys eigener Geschichte (teller/index.html), gekürzt.
// Wichtig: Debby prüft nicht jede KI-Antwort. Darum steht hier nirgends „geprüft von Debby“.
(() => {
  const BASE = '/assets/debby/';
  const el = (tag, attrs = {}, kids = []) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null || value === false) continue;
      if (key === 'text') node.textContent = value; else if (key === 'class') node.className = value; else node.setAttribute(key, value);
    }
    for (const kid of [].concat(kids)) if (kid) node.append(kid);
    return node;
  };
  const track = (place, what) => { try { window.gtag?.('event', 'debby_' + what, { place }); } catch {} };

  const full = () => el('div', { class: 'debby debby-full' }, [
    el('p', { class: 'debby-tagline', text: 'Damals Altenpflegerin. Heute Gründerin von Demenz Coach.' }),
    el('div', { class: 'debby-pair' }, [
      el('img', { src: BASE + 'debby-damals.webp', width: 438, height: 548, alt: 'Damals: Debby Frey in grüner Schutzkleidung in der Pflege', loading: 'lazy', decoding: 'async' }),
      el('img', { src: BASE + 'debby-heute.webp', width: 438, height: 548, alt: 'Heute: Debby Frey mit dem Handy und der Demenz Coach App', loading: 'lazy', decoding: 'async' })
    ]),
    el('div', { class: 'debby-head' }, [el('p', { class: 'debby-name', text: 'Debby Frey' }), el('p', { class: 'debby-role', text: 'Altenpflegerin und Gründerin von Demenz Coach' })]),
    el('div', { class: 'debby-story' }, [
      el('p', { text: 'Ich bin Altenpflegerin. Ich habe in der Gerontopsychiatrie, in der Palliativpflege und in der Demenzbegleitung gearbeitet.' }),
      el('p', { text: 'Meine Oma hatte Alzheimer. Ich weiß, wie anders es sich anfühlt, wenn es der eigene Mensch ist.' }),
      el('p', { text: 'Darum habe ich Demenz Coach gegründet. Damit du im schweren Moment weißt, was du sagen kannst.' }),
      el('p', { class: 'debby-sign', text: 'Deine Debby' })
    ])
  ]);

  const mini = (place) => el('aside', { class: 'debby debby-mini', 'aria-label': 'Wer steht dahinter', 'data-debby-place': place }, [
    el('img', { src: BASE + 'debby-rund-192.webp', width: 80, height: 80, alt: 'Debby Frey', loading: 'lazy', decoding: 'async' }),
    el('div', {}, [
      el('p', { class: 'debby-mini-label', text: 'Wer steht dahinter' }),
      el('p', { class: 'debby-name', text: 'Debby Frey, Altenpflegerin' }),
      el('p', { class: 'debby-line', text: 'Ihre Oma hatte Alzheimer. Darum hat sie Demenz Coach gegründet.' }),
      el('a', { class: 'debby-more', href: '/de/#debby', text: 'Debbys Geschichte lesen', onclick: () => track(place, 'mehr') })
    ])
  ]);

  window.DemenzDebby = { full, mini };
})();

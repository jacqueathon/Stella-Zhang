// Only emit fixed markup. HTML, images, embeds and links in source stay plain text.
export const escapeText = value => String(value).replace(/[&<>"']/g,
  ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[ch]);

const inline = value => escapeText(value).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');

export function parsePost(source) {
  const lines = String(source).replace(/\r/g, '').trim().split('\n');
  const title = (lines.shift() || '').replace(/^# +/, '').replaceAll('**', '').trim();
  const sections = [];
  let html = '', block = '', list = false;
  function flush() {
    if (block) html += list ? '<li>'+inline(block)+'</li>' : '<p>'+inline(block)+'</p>';
    block = '';
  }
  function end() {
    flush();
    if (list) html += '</ul>';
    list = false;
  }
  for (const line of lines) {
    const text = line.trim().replace(/\\$/, '');
    if (!text) { end(); continue; }
    if (/^#{1,3} +/.test(text)) {
      end();
      const name = text.replace(/^#{1,3} +(?:\d+\. +)?/, '').replaceAll('**','');
      sections.push(name);
      html += '<h2 tabindex="-1"><span>'+String(sections.length).padStart(2,'0')+'</span>'+escapeText(name)+'</h2>';
    } else if (/^[-*] +/.test(text)) {
      flush();
      if (!list) html += '<ul>';
      list = true;
      block = text.slice(2).trim();
    } else if (text.startsWith('> ')) {
      end();
      html += '<blockquote>'+inline(text.slice(2))+'</blockquote>';
    } else {
      block += (block ? ' ' : '') + text;
    }
  }
  end();
  return {title, sections, html};
}

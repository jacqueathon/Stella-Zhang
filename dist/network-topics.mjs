import {escapeHtml as esc} from './core.mjs';

// Counts are for the entire directory, independent of the free-text and
// bookmark filters. A topic describes a conversation, not a verified skill.
export function topicPicker(people,selected){
  const counts=new Map();
  for(const person of people){
    for(const label of person.priority?.topics||[])counts.set(label,(counts.get(label)||0)+1);
  }
  if(!counts.size&&!selected)return '';
  if(selected&&!counts.has(selected))counts.set(selected,0);
  const button=(label,count)=>`<button type="button" data-action="network-topic" data-topic="${esc(label)}"
    aria-pressed="${label===selected}" aria-controls="contactResults contactMap">${esc(label||'All contacts')} <span>${count}</span></button>`;
  const topics=[...counts].sort(([a,n],[b,m])=>m-n||a.localeCompare(b));
  return `<section data-network-topics class="net-topics" aria-label="Topics from your profile">
    <h2>What would you like to ask about?</h2>
    <p>Explore people whose listed roles relate to your saved skills and experience. Open a contact for a question and an editable note.</p>
    <div role="group" aria-label="Filter contacts by topic">${button('',people.length)}${topics.map(([name,n])=>button(name,n)).join('')}</div>
  </section>`;
}

export function contactCue(cue,person){
  if(!cue)return '';
  return `<section data-contact-cue class="net-cue">
    <strong>${esc(cue.reason)}</strong><p>${esc(cue.question)}</p>
    <button type="button" class="text-button" data-action="question-task" data-id="${esc(person.id)}"
      data-person="${esc(person.name)}" data-title="${esc(person.title)}" data-company="${esc(person.company)}"
      data-question="${esc(cue.question)}">Plan a follow-up</button></section>`;
}

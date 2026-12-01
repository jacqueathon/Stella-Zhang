import {plate} from './atlas-plate.mjs';
import {sampleSkill} from './atlas-fluid.mjs';

// Reuse the product's comparison with an explicitly illustrative profile.
// Visiting this page neither loads a demo account nor writes workspace state.
const skills = [...document.querySelectorAll('.skill-list [data-skill]')];
const terrain = document.querySelector('#skill-terrain');
if (terrain && skills.length) {
  terrain.innerHTML = plate(skills.map(button => ({
    label: button.dataset.label,
    matched: button.dataset.matched === 'true',
  })));
  for (const button of skills) {
    button.disabled = false;
    for (const event of ['click', 'focus']) button.addEventListener(event, () => sampleSkill(button));
  }
}

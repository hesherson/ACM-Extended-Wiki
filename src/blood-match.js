(() => {
  'use strict';
  const root = document.querySelector('.blood-match');
  if (!root) return;

  // The visible print and scriptless list is also the lookup for the picker.
  // B455 fnc_isBloodTypeCompatible accepts every donor for AB+ before
  // consulting BLOODTYPE_COMPATIBLE_LIST for the other seven groups.
  const matches = new Map([...root.querySelectorAll('dt')].map(term =>
    [term.textContent, term.nextElementSibling.textContent.split(', ')]
  ));
  const label = type => type.slice(0, -1) + (type.endsWith('+') ? ' positive' : ' negative');
  const ui = document.createElement('div');
  ui.className = 'blood-picker';

  function choices(name, caption, bags) {
    const group = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = caption;
    const options = document.createElement('div');
    options.className = 'blood-options';
    for (const type of matches.keys()) {
      const option = document.createElement('label');
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = name;
      radio.value = type;
      radio.setAttribute('aria-label', label(type));
      const face = document.createElement('span');
      if (bags) {
        const bag = document.createElement('img');
        bag.src = 'img/items/bloodiv_ca.png';
        bag.width = 38;
        bag.height = 38;
        bag.alt = '';
        face.append(bag);
      }
      face.append(type);
      option.append(radio, face);
      options.append(option);
    }
    group.append(legend, options);
    ui.append(group);
    return group;
  }

  const patient = choices('recipient', 'Casualty’s blood type', false);
  const bags = choices('donor', 'Whole blood bags', true);
  const answer = document.createElement('output');
  answer.setAttribute('aria-live', 'polite');
  answer.setAttribute('aria-atomic', 'true');
  const donors = [...bags.querySelectorAll('input')];
  bags.disabled = true;
  answer.textContent = 'Select the type on the dog tag to highlight compatible bags.';

  function showMatches() {
    const type = patient.querySelector(':checked')?.value;
    if (!type) return;
    const allowed = matches.get(type);
    for (const donor of donors) {
      const compatible = allowed.includes(donor.value);
      donor.checked = false;
      donor.parentElement.dataset.match = compatible ? 'yes' : 'no';
      donor.setAttribute('aria-label', label(donor.value) + (compatible ? ', compatible' : ', incompatible'));
    }
    bags.disabled = false;
    answer.removeAttribute('data-match');
    answer.textContent = type === 'AB+' ? 'AB+ accepts all eight blood types.' :
      type + ' accepts ' + allowed.join(', ').replace(/, ([^,]+)$/, ' or $1') + ' blood.';
  }

  patient.addEventListener('change', showMatches);
  bags.addEventListener('change', event => {
    const recipient = patient.querySelector(':checked').value;
    const donor = event.target.value;
    const compatible = matches.get(recipient).includes(donor);
    answer.dataset.match = compatible ? 'yes' : 'no';
    answer.textContent = donor + ' blood is ' + (compatible ? 'compatible' : 'incompatible') +
      ' with ' + recipient + ' recipients.';
  });
  ui.append(answer);
  root.append(ui);
  root.classList.add('is-ready');
})();

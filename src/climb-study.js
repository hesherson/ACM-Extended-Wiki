// B456 pressureAtAltitude uses this lapse rate up to 11,000m. This exercise
// stays below 4,900m. Gas volume is ideal, relative to a sealed pocket at
// sea level. The saturation result is a ceiling, not a patient prediction.
{
  const study = document.querySelector('.climb-study');
  if (study) {
    const height = study.querySelector('#climb-altitude');
    const show = (selector, value) => {
      const node = study.querySelector(selector);
      if (node.textContent !== value) node.textContent = value;
    };
    const percent = () => new Intl.NumberFormat(document.documentElement.lang || 'en',
      {maximumFractionDigits:1, useGrouping:false});
    let numbers = percent();
    function updateClimb() {
      const metres = Number(height.value) * 0.3048;
      const pressurized = study.querySelector('[name="pressure-level"]:checked').value === 'sea';
      const fraction = Number(study.querySelector('[name="oxygen-level"]:checked').value);
      const pressure = pressurized ? 1 : (1 - metres * 0.0065 / 288.15) ** (0.034163195 / 0.0065);
      const oxygen = fraction * pressure / 21;
      // altitudeOxygenCeiling, default threshold and interpolation. The
      // lowest reachable ratio in this example is below the 0.55 knee.
      const limit = metres < 500 || oxygen >= 1 ? 99 :
        oxygen < 0.55 ? oxygen * 78 / 0.55 : 78 + (oxygen - 0.55) * 21 / 0.45;
      const format = value => numbers.format(value) + '%';
      show('output',height.value+'ft');
      height.setAttribute('aria-valuetext',height.value+'ft');
      show('[data-pressure]',format(pressure * 100));
      show('[data-ceiling]',format(limit));
      show('[data-gas]',format(100 / pressure));
    }
    listen(study,'input',updateClimb);
    listen(study.querySelector('.climb-head > button'),'click',() => {
      height.value = height.defaultValue;
      for (const option of study.querySelectorAll('input[type=radio]')) option.checked = option.defaultChecked;
      updateClimb();
    });
    listen(window,'wiki-language-change',() => { numbers = percent(); updateClimb(); });
    updateClimb();
    study.hidden = false;
  }
}

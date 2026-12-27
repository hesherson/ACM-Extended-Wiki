/* Keep the original SVG for offline reading without scripting. Replot its
   game functions with axes in CSS pixels when the reader opens a panel. */
(() => {
  const ns = 'http://www.w3.org/2000/svg';
  const make = (tag, props, label) => {
    const element = document.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(props)) element.setAttribute(name, value);
    if (label != null) element.textContent = label;
    return element;
  };
  const colors = ['var(--chart-main)','var(--chart-compare)','var(--chart-other)'];
  for (const figure of document.querySelectorAll('.nerd-stats .physiology-chart')) {
    const key = figure.dataset.chart;
    const cfg = window.ACMEWiki.statsChart(key);
    const pressure = key === 'pressure-bleeding';
    const svg = figure.querySelector('svg');
    const labels = pressure ? ['Bleeding rate'] :
      key === 'hemorrhage-delivery' ? ['DO₂ at 75 BPM','DO₂ at 120 BPM'] :
        ['No PPV','PEEP 5','PEEP 15'];
    const names = [cfg.label,...labels];
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = cfg.min;
    slider.max = cfg.max;
    slider.step = 1;
    slider.value = pressure ? 90 : 35;
    slider.setAttribute('aria-label', cfg.label + ' (' + cfg.unit + ')');
    const results = document.createElement('output');
    results.className = 'chart-readout';
    results.id = key + '-readings';
    results.setAttribute('aria-live','off');
    slider.setAttribute('aria-describedby', results.id);
    const metrics = names.map((name,i) => {
      const metric = document.createElement('span');
      if (i) metric.style.setProperty('--series',colors[i-1]);
      const caption = document.createElement('span');
      caption.textContent = name;
      const value = document.createElement('strong');
      metric.append(caption,value);
      results.append(metric);
      return value;
    });
    figure.dataset.noGlossary = '';
    figure.prepend(results);
    svg.after(slider);
    svg.classList.add('chart-interactive');
    const title = svg.querySelector(':scope>title');
    const description = svg.querySelector(':scope>desc');
    const marker = make('g', {'aria-hidden':'true'});
    const markerLine = make('line', {stroke:'var(--label)','stroke-dasharray':'3 3'});
    const dots = labels.map((_,i)=>make('circle',{r:4.5,fill:colors[i],stroke:'var(--page-bg)','stroke-width':2}));
    marker.append(markerLine,...dots);
    const left = 44, top = 14;
    let right = 0, bottom = 0;
    const projectX = x => left + (right-left) * (x-cfg.min) / (cfg.max-cfg.min);
    const projectY = y => bottom - (bottom-top) * y/cfg.ymax;
    const pretty = number => String(+number.toFixed(pressure ? 2 : 1));
    function read() {
      const x = Number(slider.value);
      const values = cfg.values(x);
      metrics[0].textContent = x + (pressure ? ' mmHg' : '%');
      slider.setAttribute('aria-valuetext', metrics[0].textContent);
      markerLine.setAttribute('x1',projectX(x));
      markerLine.setAttribute('x2',projectX(x));
      values.forEach((y,i) => {
        metrics[i+1].textContent = pretty(y) + (cfg.valueUnit || '%');
        dots[i].setAttribute('cx',projectX(x));
        dots[i].setAttribute('cy',projectY(y));
      });
    }
    function draw() {
      const width = svg.clientWidth;
      if (!width) return;
      const height = Math.round(Math.max(186,Math.min(width*.405,265)));
      right = width - 16;
      bottom = height - 29;
      svg.setAttribute('viewBox','0 0 ' + width + ' ' + height);
      svg.replaceChildren(title,description);
      const ticks = pressure ? [0,.5,1,1.5,2] : cfg.ymax === 125 ? [0,25,50,75,100,125] : [0,50,100,150];
      for (const y of ticks) {
        const py = projectY(y);
        svg.append(make('line',{x1:left,x2:right,y1:py,y2:py,stroke:'var(--rule-2)'}));
        svg.append(make('text',{x:left-8,y:py+4,'text-anchor':'end'},y + (cfg.valueUnit || '%')));
      }
      const divisions = pressure ? 4 : 5;
      for (let i=0;i<=divisions;i++) {
        const tick = i * cfg.max / divisions;
        const px = projectX(tick);
        svg.append(make('line',{x1:px,x2:px,y1:top,y2:bottom,stroke:'var(--rule)'}));
        svg.append(make('text',{x:px,y:bottom+20,'text-anchor':'middle'},tick));
      }
      const points = Array.from({length:cfg.max+1},(_,x)=>cfg.values(x));
      labels.forEach((_,i) => {
        const pairs = points.map((series,x) => projectX(x) + ',' + projectY(series[i]));
        // A missing MAP has its own fallback. Do not connect it to the positive pressure curve.
        if (pressure) {
          pairs.shift();
          svg.append(make('circle',{cx:left,cy:projectY(1),r:3.4,fill:colors[0]}));
        }
        svg.append(make('polyline',{points:pairs.join(' '),fill:'none',stroke:colors[i],
          'stroke-width':2.4,'stroke-dasharray':['none','8 4','3 3'][i]}));
      });
      markerLine.setAttribute('y1',top);
      markerLine.setAttribute('y2',bottom);
      svg.append(marker);
      read();
    }
    function point(event) {
      if (right <= left) return;
      const px = event.clientX - svg.getBoundingClientRect().left;
      slider.value = Math.round(cfg.max * (px-left)/(right-left));
      read();
    }
    slider.addEventListener('input',read);
    svg.addEventListener('pointerdown',point);
    svg.addEventListener('pointermove',e=>{ if (e.pointerType === 'mouse' || e.buttons) point(e); });
    new ResizeObserver(draw).observe(svg);
    figure.closest('.nerd-stats').addEventListener('toggle',draw);
    read();
    draw();
  }
})();

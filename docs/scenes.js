'use strict';

// Every reveal is tied to a sentence in the recording. Seeking needs no animation history.
const pad = n => String(n).padStart(2, '0');
const step = (cue, markup, cls='') => `<div class="${cls}" data-step="${cue}">${markup}</div>`;
const note = (text,cue=0) => step(cue,text,'note');
const metric = (num, text, cue=0) =>
  step(cue,`<strong>${num}</strong><p>${text}</p>`,'metric');
const row = (cue,title,value,mod='') =>
  step(cue,`<span>${title}</span><b>${value}</b>`,'ledger-row '+mod);
const bar = (cue,name,amount,width,mod='') =>
  step(cue,`<div><span>${name}</span><b>${amount}</b></div><i style="--width:${width}%"></i>`,'column '+mod);
const page = (heading, body, style='') =>
  `<div class="page-body ${style}"><h3>${heading}</h3><div class="field">${body}</div></div>`;
const split = (a,b,style='')=>`<div class="split ${style}"><div>${a}</div><div>${b}</div></div>`;
const photo = (slug, text) => `<div class="photo"><img alt="" src="media/${slug}.webp"></div><div class="left-copy">${text}</div>`;
const dotGrid = (n,active) => Array.from({length:n},(_,i)=>
  `<i class="${i>=n-active?'orange':''}"></i>`).join('');

function routeDiagram() {
  return `<svg class="route" viewBox="0 0 900 260" role="img" aria-label="Pierwsza trasa prowadzi do domu, z powrotem do oddziału i ponownie do domu. Druga prowadzi z oddziału do punktu odbioru.">
    <defs>
      <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.3" fill="#ffffff38"/></pattern>
    </defs>
    <rect width="900" height="260" fill="url(#grid)"/>
    <g fill="none" stroke="#72858b" stroke-width="2" opacity=".36">
      <path d="M22 94H826M202 5V239M401 3V239M599 10V258M702 0V258M20 175H842"/>
      <path d="M88 241 274 59H897M427 256 634 54M42 133H848M251 216H876"/>
    </g>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="5">
      <path data-draw="1" stroke="#ffc166" d="M110 101H358V44H738"/>
      <path data-draw="1" data-delay=".5" stroke-dasharray="7 7" stroke="#eb9364" d="M738 58H372V115H110"/>
      <path data-draw="2" stroke="#fff1d2" d="M110 129H386V72H738"/>
      <path data-draw="3" stroke="#86edde" d="M110 158H200V216H599"/>
    </g>
    <g fill="#071c24" stroke="currentColor" stroke-width="3">
      <circle cx="109" cy="128" r="35"/><circle cx="746" cy="57" r="29"/><circle cx="602" cy="216" r="26"/>
      <path d="m91 122 18-11 18 11v22H91zM99 143v-14h20v14M730 55l16-15 16 15m-4-3v20h-24V52M591 204h22v24h-22zM602 204v24M591 216h22"/>
    </g>
    <text x="54" y="200">Oddział</text><text x="790" y="65">Dom</text><text x="645" y="225">Punkt odbioru</text>
  </svg>`;
}

const business = [
  () => `<div class="cover"><div class="cover-label">Logistyka miejska</div>
    <h3>Ile kosztuje<br><em>druga próba</em><br>doręczenia?</h3>
    <p>Analiza dla zarządu</p></div>`,
  () => page('Co się stało z 50 000 paczek?',
    split(`<div class="dot-grid" aria-hidden="true">${dotGrid(500,40)}</div>
      <small>Jeden punkt oznacza 100 paczek</small>`,
      metric('46 000','doręczeń za pierwszym razem',1)+metric('4 000','ponownych prób doręczenia',2)+
      note('8% przesyłek wymagało drugiej wizyty.',3),'wide-left'), 'parcels'),
  () => page('Koszt dodatkowego przystanku',
    split(row(1,'Przewoźnik','6 zł')+row(2,'Ponowne sortowanie','3 zł')+row(2,'Obsługa zgłoszenia','1 zł')+
      row(3,'Razem za próbę','10 zł','total'),
      metric('40 000 zł','w ciągu czterech tygodni',4)+note('4 000 powrotów × 10 zł',4)),'paper'),
  () => page('Dlaczego kurier wraca?',
    split(bar(1,'Błędny adres','900',37.5)+bar(2,'Brak dostępu do budynku','700',29.17)+
      bar(3,'Nieobecność odbiorcy','2 400',100,'hot'),
      metric('60%','powrotów wynika z nieobecności odbiorcy',4),'wide-left')),
  () => photo('punkt',`<h3>Wybór przed wyjazdem</h3>
    ${row(1,'Wieczorem','Zapowiedź dostawy')}
    ${row(2,'Odbiorca','Wybór punktu')}
    ${row(3,'Do 20:00','Zmiana trasy')}
    ${row(4,'Rano','Wyjazd kuriera','total')}`),
  () => page('Dwie trasy tej samej paczki',routeDiagram()+
    `<div class="chart-key">${step(1,'Ponowna wizyta w domu')}${step(3,'Dostawa do punktu')}</div>`),
  () => page('O ile może spaść liczba powrotów?',
    split(metric('−800','wizyt, jeśli unikniemy co trzeciego powrotu pod pusty adres',1)+note('Zakładamy tyle samo błędnych adresów i problemów z wejściem.',2),
      bar(0,'Dotychczas','4 000',100)+bar(3,'Po zmianie','3 200',80,'hot')+
      row(4,'Odsetek powrotów','z 8% do 6,4%','total')),'paper'),
  () => page('Ile zostanie po opłatach?',
    split(row(0,'800 powrotów mniej','+8 000 zł')+
      row(2,'Wysyłka po 5 gr','−2 500 zł')+row(2,'System po 3 gr','−1 500 zł')+
      note('Opłaty obejmują 50 000 paczek.',1),
      metric('+4 000 zł','co cztery tygodnie po wdrożeniu',3)+note('Prognoza przed kosztem integracji.',4))),
  () => page('Kiedy pokryjemy koszty?',
    `<div class="sensitivity">
      <div class="axis-label">Wynik za 4 tygodnie</div><div class="zero"></div>
      ${step(1,'<i></i><b>−2 000 zł</b><span>200</span>','down')}
      ${step(2,'<i></i><b>0 zł</b><span>400</span>','flat')}
      ${step(3,'<i></i><b>+4 000 zł</b><span>800</span>','up')}
      <small>Liczba unikniętych powrotów</small>
    </div>`,'paper'),
  () => photo('sortownia',`<h3>Próba w jednym oddziale</h3>
    ${metric('4 tygodnie','Losowy przydział w tych samych rejonach')}
    ${row(2,'Zwykła obsługa','10 000 paczek')}
    ${row(3,'Z wiadomością','10 000 paczek','total')}
    ${note('Obie grupy badamy w tym samym czasie.',4)}`),
  () => page('Jakiego wyniku oczekujemy?',
    split(bar(0,'Grupa kontrolna','800 powrotów',100)+bar(1,'Grupa z wiadomością','640 powrotów',80,'hot')+
      note('Obie grupy liczą po 10 000 przesyłek.',2),
      metric('−160','dodatkowych kursów',2)+note('Uwzględniamy także odbiorców, którzy nie kliknęli w link.',3),'wide-left')),
  () => page('Czy jakość dostawy się utrzyma?',
    `<div class="quality">
      ${step(1,'<strong>01</strong><h4>Terminowość</h4><p>Odsetek paczek dostarczonych w obiecanym terminie</p>')}
      ${step(2,'<strong>02</strong><h4>Obsługa klienta</h4><p>Liczba zgłoszeń na 1 000 paczek w każdej grupie</p>')}
    </div>${note('Jeśli pogorszy się choć jeden wynik, wstrzymamy rozszerzenie usługi.',3)}`,'paper'),
  () => page('Ile kosztuje pilotaż?',
    split(row(0,'Integracja z sortownią','6 000 zł')+row(1,'Obsługa 10 000 paczek','800 zł')+
      row(2,'Budżet pilotażu','6 800 zł','total'),
      metric('5 200 zł','koszt netto przy osiągnięciu celu',3)+note('Od budżetu odejmujemy 1 600 zł za 160 unikniętych kursów.',3))),
  () => `<div class="finale"><h3>Rekomendacja dla zarządu</h3>
    <div class="closing"><strong>6 800 zł</strong><p>na cztery tygodnie pilotażu<br>w jednym oddziale</p></div>
    ${step(2,'<b>Warunek rozszerzenia</b><p>Co najmniej 160 powrotów mniej na 10 000 paczek bez pogorszenia jakości dostaw.</p>')}
    ${note('Jeśli wynik będzie bliski progu, powtórzymy pomiar.',3)}</div>`,
];

const codeLine = (operator, emphasis=false) =>
  `<code><span>return</span> kwotaGr <mark class="${emphasis?'lit':''}">${operator}</mark> <b>15_000</b> ? <b>0</b> : <b>1_299</b>;</code>`;
const editor = () =>
  `<div class="editor"><small>dostawa.mjs</small>
    <pre><code><span>export function</span> <em>kosztDostawy</em>(kwotaGr) {</code>
  ${codeLine('&gt;',true)}
<code>}</code></pre></div>`;
const promptLine = (i,copy) => step(i,`<b>Copilot Chat</b><p data-type>${copy}</p>`,'prompt');
const results = () => `<div class="results">
  ${['14 999','15 000','15 001'].map((value,i)=>row(1,value+' gr',
    i===1 ? 'Błąd' : 'OK', i===1 ? 'bad':'pass')).join('')}</div>`;

const tutorial = [
  () => `<div class="cover"><div class="cover-label">JavaScript</div>
    <h3>GitHub<br><em>Copilot</em></h3><p>Jak przetestować próg<br>darmowej dostawy?</p></div>`,
  () => page('Zaznacz funkcję w edytorze',editor()+
    step(1,'<p>Koszyk <b>150,00 zł</b></p><p>Dostawa <b class="bad">12,99 zł</b></p>','receipt')+
    note('150,00 zł to 15 000 groszy.',3)),
  () => page('Co zwróci funkcja dla 15 000 gr?',
    promptLine(0,'Wyjaśnij wynik dla kwoty 15 000 gr. Zachowaj kod bez zmian.')+
    `<div class="evaluation">
      ${step(1,'<code>15_000 &gt; 15_000</code>')}
      ${step(2,'<code class="bad">false</code>')}
      ${step(3,'<code>1_299 gr</code>')}
    </div>`+note('Warunek pomija kwotę równą progowi.',2)),
  () => page('Poproś o trzy testy graniczne',
    promptLine(0,'Napisz testy w node:test. Darmowa dostawa obowiązuje od 150 zł włącznie.')+
    `<div class="cases">
      ${step(1,'<small>Poniżej progu</small><b>149,99 zł</b><p>Opłata 12,99 zł</p>')}
      ${step(2,'<small>Na progu</small><b>150,00 zł</b><p>Opłata 0 zł</p>')}
      ${step(2,'<small>Powyżej progu</small><b>150,01 zł</b><p>Opłata 0 zł</p>')}
    </div>`),
  () => page('Który test wykryje błąd?',
    `<div class="terminal" data-step="0"><code><em>$</em> <span data-type>node --test dostawa.test.mjs</span></code></div>`+
    split(results(),step(2,'<h4 class="bad">Koszyk 150,00 zł</h4>')+
      row(2,'Oczekiwano','0 gr')+row(2,'Zwrócono','1 299 gr','bad'),'short')),
  () => page('Czy wystarczy jeden znak?',
    promptLine(0,'Popraw wyłącznie warunek w funkcji. Pozostaw testy bez zmian.')+
    `<div class="diff">
      ${step(1,'<span>−</span>'+codeLine('&gt;',true),'bad')}
      ${step(1,'<span>+</span>'+codeLine('&gt;=',true),'pass')}
    </div>`+step(3,'3 testy zakończone powodzeniem','test-success')),
  () => page('Nowy próg wynosi 200 zł',
    note('Jakie trzy wartości sprawdzisz? Zatrzymaj pokaz i zanotuj odpowiedź.')+
    `<div class="cases quiz">
      ${step(2,'<small>Poniżej progu</small><b>199,99 zł</b><p>Opłata 12,99 zł</p>')}
      ${step(2,'<small>Na progu</small><b>200,00 zł</b><p>Opłata 0 zł</p>')}
      ${step(2,'<small>Powyżej progu</small><b>200,01 zł</b><p>Opłata 0 zł</p>')}
    </div>`+note('Sprawdź własną odpowiedź w ćwiczeniu pod pokazem.',4)),
];

function mountScene(stage,key,index,chapter,count) {
  const biz = key==='dostawa';
  const markup = (biz?business:tutorial)[index]();
  const context = biz?'Logistyka miejska':'GitHub Copilot';
  stage.className = 'stage ' + key + (index?' body-scene':' poster');
  stage.innerHTML = markup + (index ? `<div class="slug"><span>${context}</span><span>${pad(index+1)} / ${pad(count)}</span></div>` : '');
  if (!index) {
    stage.style.opacity = 1;
    return createCover(stage, key);
  }
  const clamp = t=>Math.max(0,Math.min(t,1));
  const ease = t=>1-Math.pow(1-clamp(t),3);
  const elements = selector=>[...stage.querySelectorAll(selector)];
  const cues = chapter.cues;
  const start = i=>i===0?chapter.start-.65:cues[i][0]-.12;
  const steps = elements('[data-step]');
  const first = Math.min(...steps.map(el=>Number(el.dataset.step)));
  const reveals=steps.map(el=>{
    const i=Number(el.dataset.step);
    return {el, t0:start(i===first?0:i), bar:el.querySelector('i')};
  });
  const strokes=elements('[data-draw]').map(el=>{
    const i=Number(el.dataset.draw), length=el.getTotalLength();
    const span=cues[i][1]-cues[i][0];
    const delay=Number(el.dataset.delay||0);
    el.style.strokeDasharray=String(length);
    return {el,length,t0:start(i)+span*delay,duration:span*(i===1?.46:.85)};
  });
  const typed=elements('[data-type]').map(el=>{
    const i=Number(el.closest('[data-step]')?.dataset.step||0);
    return {el,text:el.textContent,t0:cues[i][0],duration:Math.min(3.2,cues[i][1]-cues[i][0])};
  });
  const dots=stage.querySelector('.dot-grid');
  return f=>{
    stage.style.setProperty('--progress',f.reduced?0:f.progress.toFixed(5));
    const enter = f.reduced ? 1 : ease(f.localTime/.48);
    stage.style.opacity = .8+.2*enter;
    for(const {el,t0,bar} of reveals) {
      const t = f.time-t0;
      const v = f.reduced ? Number(t>=0) : ease(t/.62);
      el.style.opacity = v;
      el.style.translate = '0 '+((1-v)*1.5)+'cqw';
      if (bar) bar.style.setProperty('--fill',f.reduced?1:ease(t/1.1));
    }
    for (const {el,length,t0,duration} of strokes) {
      el.style.strokeDashoffset=length*(1-(f.reduced?Number(f.time>=t0):clamp((f.time-t0)/duration)));
    }
    for(const {el,text,t0,duration} of typed) {
      const n = Math.floor(text.length*clamp((f.time-t0)/duration));
      const next = f.reduced?text:text.slice(0,n);
      if (el.textContent!==next) el.textContent=next;
    }
    if (dots) {
      dots.classList.toggle('highlight', f.cue>=2);
      dots.style.clipPath = f.reduced?'none':`inset(0 0 ${100*(1-ease(f.localTime/2.5))}% 0)`;
    }
  };
}

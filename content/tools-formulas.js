// Formula sheets tool: built-in study formula sheets rendered with CSS/DOM helpers, search and notes.
const TOOLS_FORMULAS = (() => {
  const html = `
        <div class="notice">
          <span class="tic" data-ico="info" aria-hidden="true"></span>
          <span><strong>Study reference.</strong> Your school or state exam sheet may differ. Use these for class and homework.</span>
        </div>
        <div class="grid formula-grid">
          <div class="card sheets-card">
            <h2 class="card-title">Sheets</h2>
            <div class="formula-classes" id="formulaClasses" hidden></div>
            <div class="search-field">
              <span class="tic" data-ico="search" aria-hidden="true"></span>
              <input id="formulaSearch" type="search" placeholder="Search formulas…" aria-label="Search formulas">
            </div>
            <div class="sheet-list" id="sheetList"></div>
            <div class="tip-box">Copy a formula as plain text for your notes. Your own notes stay under each formula.</div>
          </div>
          <div class="formula-main">
            <div class="formula-head">
              <div>
                <h2 id="sheetTitle">Years 7–10 Mathematics</h2>
                <p class="muted" id="sheetSub">Core formulas for class and homework.</p>
              </div>
              <span class="chip" id="formulaCount"></span>
            </div>
            <div class="formula-cards" id="formulaCards"></div>
            <div class="card sheet-notes">
              <label class="field-label" for="sheetNotes" id="sheetNotesLabel">My notes for this sheet</label>
              <textarea id="sheetNotes" rows="3" maxlength="300" placeholder="Write your own reminder for this sheet…"></textarea>
            </div>
          </div>
        </div>`;

const SHEETS = [
  {
    id: 'math10', name: 'Years 7–10 Mathematics', short: 'Years 7–10 Maths', sub: 'Core formulas for class and homework.',
    formulas: [
      { id: 'pythagoras', name: 'Pythagoras’ theorem', html: '<var>c</var><sup>2</sup> = <var>a</var><sup>2</sup> + <var>b</var><sup>2</sup>',
        where: '<strong>c</strong> is the hypotenuse (opposite the right angle); <strong>a</strong> and <strong>b</strong> are the other two sides. Lengths in the same unit.',
        tip: 'Only works for right-angled triangles. Find the hypotenuse first.',
        copy: 'c² = a² + b²' },
      { id: 'circle-area', name: 'Area of a circle', html: '<var>A</var> = π<var>r</var><sup>2</sup>',
        where: '<strong>A</strong> = area (units²); <strong>r</strong> = radius (half the diameter).',
        tip: 'Check whether you were given the diameter or the radius.', copy: 'A = πr²' },
      { id: 'gradient', name: 'Gradient of a line', html: '<var>m</var> = <span class="frac"><span class="num"><var>y</var><sub>2</sub> − <var>y</var><sub>1</sub></span><span class="den"><var>x</var><sub>2</sub> − <var>x</var><sub>1</sub></span></span>',
        where: '<strong>m</strong> = gradient; (<strong>x</strong><sub>1</sub>, <strong>y</strong><sub>1</sub>) and (<strong>x</strong><sub>2</sub>, <strong>y</strong><sub>2</sub>) are two points on the line.',
        tip: 'Rise over run: keep the point order the same on top and bottom.', copy: 'm = (y₂ − y₁) / (x₂ − x₁)' },
      { id: 'trig-ratio', name: 'Sine ratio (SOH CAH TOA)', html: 'sin <var>θ</var> = <span class="frac"><span class="num">opposite</span><span class="den">hypotenuse</span></span>',
        where: '<strong>θ</strong> = angle; the opposite side is across from θ; the hypotenuse is the longest side.',
        tip: 'Label the sides from the angle you are using, not from the right angle.', copy: 'sin θ = opposite / hypotenuse' },
      { id: 'simple-interest', name: 'Simple interest', html: '<var>I</var> = <var>P</var> × <var>r</var> × <var>t</var>',
        where: '<strong>I</strong> = interest ($); <strong>P</strong> = principal ($); <strong>r</strong> = yearly rate as a decimal; <strong>t</strong> = time in years.',
        tip: 'Write 4.5% as 0.045. Total amount = P + I.', copy: 'I = P × r × t' },
      { id: 'compound-interest', name: 'Compound interest', html: '<var>A</var> = <var>P</var>(1 + <var>r</var>)<sup><var>n</var></sup>',
        where: '<strong>A</strong> = total amount; <strong>P</strong> = principal; <strong>r</strong> = rate per compounding period as a decimal; <strong>n</strong> = number of periods.',
        tip: 'If the rate is yearly but compounds monthly, divide the rate by 12 and multiply the years by 12.', copy: 'A = P(1 + r)ⁿ' },
      { id: 'prism-volume', name: 'Volume of a prism', html: '<var>V</var> = <var>A</var> × <var>h</var>',
        where: '<strong>V</strong> = volume (units³); <strong>A</strong> = area of the base; <strong>h</strong> = height.',
        tip: 'The base can be any shape. Find its area first.', copy: 'V = A × h' },
    ],
  },
  {
    id: 'math11', name: 'Years 11–12 Mathematics', short: 'Years 11–12 Maths', sub: 'Common formulas for senior maths subjects.',
    formulas: [
      { id: 'quadratic', name: 'Quadratic formula', html: '<var>x</var> = <span class="frac"><span class="num">−<var>b</var> ± √<span class="radicand"><var>b</var><sup>2</sup> − 4<var>ac</var></span></span><span class="den">2<var>a</var></span></span>',
        where: 'For <strong>ax² + bx + c = 0</strong> with a ≠ 0. The discriminant b² − 4ac tells you how many real solutions there are.',
        tip: 'Check whether the question wants exact form (with surds) or a decimal answer.', copy: 'x = (−b ± √(b² − 4ac)) / (2a)' },
      { id: 'power-rule', name: 'Derivative of a power', html: '<span class="frac"><span class="num"><var>d</var></span><span class="den"><var>dx</var></span></span>(<var>x</var><sup><var>n</var></sup>) = <var>n</var><var>x</var><sup><var>n</var> − 1</sup>',
        where: '<strong>n</strong> is a constant. Differentiate term by term for polynomials.',
        tip: 'The derivative of a constant is 0.', copy: 'd/dx (xⁿ) = n xⁿ⁻¹' },
      { id: 'sine-rule', name: 'Sine rule', html: '<span class="frac"><span class="num"><var>a</var></span><span class="den">sin <var>A</var></span></span> = <span class="frac"><span class="num"><var>b</var></span><span class="den">sin <var>B</var></span></span> = <span class="frac"><span class="num"><var>c</var></span><span class="den">sin <var>C</var></span></span>',
        where: '<strong>a</strong> is opposite angle <strong>A</strong>, and so on, in any triangle. Angles can be in degrees or radians.',
        tip: 'Use when you know a matching side-and-angle pair.', copy: 'a / sin A = b / sin B = c / sin C' },
      { id: 'cosine-rule', name: 'Cosine rule', html: '<var>c</var><sup>2</sup> = <var>a</var><sup>2</sup> + <var>b</var><sup>2</sup> − 2<var>ab</var> cos <var>C</var>',
        where: '<strong>C</strong> is the angle between sides <strong>a</strong> and <strong>b</strong>; <strong>c</strong> is the side opposite C.',
        tip: 'Use when you know two sides and the included angle, or all three sides.', copy: 'c² = a² + b² − 2ab cos C' },
      { id: 'arith-seq', name: 'Arithmetic sequence', html: '<var>a</var><sub><var>n</var></sub> = <var>a</var><sub>1</sub> + (<var>n</var> − 1)<var>d</var>',
        where: '<strong>a</strong><sub>1</sub> = first term; <strong>d</strong> = common difference; <strong>n</strong> = term number.',
        tip: 'Sum of the first n terms: Sₙ = n/2 (2a₁ + (n − 1)d).', copy: 'aₙ = a₁ + (n − 1)d' },
      { id: 'definite-integral', name: 'Integrating a power', html: '∫ <var>x</var><sup><var>n</var></sup> <var>dx</var> = <span class="frac"><span class="num"><var>x</var><sup><var>n</var> + 1</sup></span><span class="den"><var>n</var> + 1</span></span> + <var>C</var>',
        where: 'Valid for <strong>n ≠ −1</strong>. <strong>C</strong> is the constant of integration.',
        tip: 'Try differentiating your answer to check it.', copy: '∫ xⁿ dx = xⁿ⁺¹ / (n + 1) + C' },
      { id: 'log-law', name: 'Logarithm laws', html: 'log<sub><var>a</var></sub>(<var>xy</var>) = log<sub><var>a</var></sub><var>x</var> + log<sub><var>a</var></sub><var>y</var>',
        where: '<strong>a</strong> &gt; 0, a ≠ 1; <strong>x</strong> &gt; 0 and <strong>y</strong> &gt; 0.',
        tip: 'Also: log(x/y) = log x − log y and log(xᵏ) = k log x.', copy: 'log_a(xy) = log_a x + log_a y' },
    ],
  },
  {
    id: 'science10', name: 'Years 7–10 Science', short: 'Years 7–10 Science', sub: 'Density, forces, energy, magnification and waves.',
    formulas: [
      { id: 'sci-density', name: 'Density', html: '<var>ρ</var> = <span class="frac"><span class="num"><var>m</var></span><span class="den"><var>V</var></span></span>',
        where: '<strong>ρ</strong> = density (kg/m³ or g/cm³); <strong>m</strong> = mass (kg or g); <strong>V</strong> = volume (m³ or cm³).',
        tip: 'Keep the mass and volume units matching. 1 g/cm³ = 1000 kg/m³.', copy: 'ρ = m / V' },
      { id: 'sci-speed', name: 'Speed', html: '<var>v</var> = <span class="frac"><span class="num"><var>s</var></span><span class="den"><var>t</var></span></span>',
        where: '<strong>v</strong> = speed (m/s); <strong>s</strong> = distance (m); <strong>t</strong> = time (s).',
        tip: 'On a distance–time graph, the gradient is the speed.', copy: 'v = s / t' },
      { id: 'sci-force', name: 'Unbalanced force', html: '<var>F</var><sub>net</sub> = <var>m</var><var>a</var>',
        where: '<strong>F</strong><sub>net</sub> = net force (N); <strong>m</strong> = mass (kg); <strong>a</strong> = acceleration (m/s²).',
        tip: 'If the forces are balanced, net force is 0 and the speed stays the same.', copy: 'F_net = m a' },
      { id: 'sci-weight', name: 'Weight', html: '<var>W</var> = <var>m</var><var>g</var>',
        where: '<strong>W</strong> = weight (N); <strong>m</strong> = mass (kg); <strong>g</strong> = gravitational field strength, 9.8 N/kg near Earth.',
        tip: 'Mass is in kilograms and does not change. Weight is a force in newtons.', copy: 'W = m g' },
      { id: 'sci-magnification', name: 'Magnification', html: '<var>M</var> = <span class="frac"><span class="num">image size</span><span class="den">actual size</span></span>',
        where: '<strong>M</strong> = magnification (no units); image size and actual size must be in the same unit.',
        tip: 'Actual size = image size ÷ magnification.', copy: 'M = image size / actual size' },
      { id: 'sci-efficiency', name: 'Efficiency', html: 'efficiency = <span class="frac"><span class="num">useful output</span><span class="den">total input</span></span> × 100%',
        where: 'Useful output is the energy or power you want; total input is the energy or power supplied. Use the same unit for both.',
        tip: 'A real machine always has efficiency below 100%.', copy: 'efficiency = (useful output / total input) × 100%' },
      { id: 'sci-period', name: 'Period and frequency', html: '<var>T</var> = <span class="frac"><span class="num">1</span><span class="den"><var>f</var></span></span>',
        where: '<strong>T</strong> = period (s); <strong>f</strong> = frequency (Hz).',
        tip: 'A wave with frequency 2 Hz has a period of 0.5 s.', copy: 'T = 1 / f' },
    ],
  },
  {
    id: 'biology', name: 'Biology', short: 'Biology', sub: 'Cells, magnification, genetics and energy processes.',
    formulas: [
      { id: 'bio-actual-size', name: 'Actual size (microscope)', html: 'actual size = <span class="frac"><span class="num">image size</span><span class="den">magnification</span></span>',
        where: 'Image size is measured on the drawing or micrograph; magnification is given on the microscope or image.',
        tip: 'Measure in the same unit, then convert to µm (1 mm = 1000 µm) if asked.', copy: 'actual size = image size / magnification' },
      { id: 'bio-savolume', name: 'Surface area to volume ratio', html: 'SA : V = <span class="frac"><span class="num">6</span><span class="den"><var>s</var></span></span>',
        where: 'For a cube with side length <strong>s</strong>: SA = 6s² and V = s³. Use the same unit for SA and V.',
        tip: 'Smaller cells have a larger SA:V ratio, so substances move in and out faster.', copy: 'SA : V = 6 / s (cube)' },
      { id: 'bio-mitotic', name: 'Mitotic index', html: 'mitotic index = <span class="frac"><span class="num">cells in mitosis</span><span class="den">total cells counted</span></span> × 100%',
        where: 'Count cells clearly in mitosis (not interphase) and divide by all cells counted.',
        tip: 'Count a few hundred cells for a more reliable value.', copy: 'mitotic index = (cells in mitosis / total cells) × 100%' },
      { id: 'bio-photosynthesis', name: 'Photosynthesis', html: '6CO<sub>2</sub> + 6H<sub>2</sub>O → C<sub>6</sub>H<sub>12</sub>O<sub>6</sub> + 6O<sub>2</sub>',
        where: 'Carbon dioxide and water react in chloroplasts, using light energy and chlorophyll, to make glucose and oxygen.',
        tip: 'The products are the reactants of aerobic respiration.', copy: '6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂' },
      { id: 'bio-respiration', name: 'Aerobic respiration', html: 'C<sub>6</sub>H<sub>12</sub>O<sub>6</sub> + 6O<sub>2</sub> → 6CO<sub>2</sub> + 6H<sub>2</sub>O',
        where: 'Glucose reacts with oxygen in cells to release energy as ATP, with carbon dioxide and water as waste products.',
        tip: 'Anaerobic respiration releases much less energy and makes lactic acid in muscle.', copy: 'C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O (+ energy)' },
      { id: 'bio-hardy', name: 'Hardy–Weinberg', html: '<var>p</var> + <var>q</var> = 1 &nbsp; and &nbsp; <var>p</var><sup>2</sup> + 2<var>pq</var> + <var>q</var><sup>2</sup> = 1',
        where: '<strong>p</strong> = frequency of the dominant allele; <strong>q</strong> = frequency of the recessive allele. p² is homozygous dominant, 2pq is heterozygous and q² is homozygous recessive.',
        tip: 'Only applies to large populations with no selection, mutation, migration or non-random mating.', copy: 'p + q = 1; p² + 2pq + q² = 1' },
    ],
  },
  {
    id: 'physics', name: 'Physics', short: 'Physics', sub: 'Motion, forces, energy, electricity and waves.',
    formulas: [
      { id: 'speed', name: 'Speed', html: '<var>v</var> = <span class="frac"><span class="num"><var>s</var></span><span class="den"><var>t</var></span></span>',
        where: '<strong>v</strong> = speed (m/s); <strong>s</strong> = distance (m); <strong>t</strong> = time (s).',
        tip: 'Convert km/h to m/s by dividing by 3.6.', copy: 'v = s / t' },
      { id: 'newton2', name: 'Newton’s second law', html: '<var>F</var><sub>net</sub> = <var>m</var><var>a</var>',
        where: '<strong>F</strong> = net force (N); <strong>m</strong> = mass (kg); <strong>a</strong> = acceleration (m/s²).',
        tip: 'Use the net force, not just one applied force.', copy: 'F_net = m a' },
      { id: 'work', name: 'Work', html: '<var>W</var> = <var>F</var><var>s</var>',
        where: '<strong>W</strong> = work (J); <strong>F</strong> = force (N); <strong>s</strong> = distance moved in the direction of the force (m).',
        tip: 'If the force is at an angle, use the component along the motion: W = Fs cos θ.', copy: 'W = F s' },
      { id: 'power', name: 'Power', html: '<var>P</var> = <span class="frac"><span class="num"><var>E</var></span><span class="den"><var>t</var></span></span>',
        where: '<strong>P</strong> = power (W); <strong>E</strong> = energy transferred (J); <strong>t</strong> = time (s).',
        tip: '1 kW = 1000 W. Electrical power is also P = VI.', copy: 'P = E / t' },
      { id: 'ohms-law', name: 'Ohm’s law', html: '<var>V</var> = <var>I</var><var>R</var>',
        where: '<strong>V</strong> = voltage (V); <strong>I</strong> = current (A); <strong>R</strong> = resistance (Ω).',
        tip: 'In a series circuit, current is the same through each component.', copy: 'V = I R' },
      { id: 'gpe', name: 'Gravitational potential energy', html: '<var>U</var> = <var>m</var><var>g</var><var>h</var>',
        where: '<strong>U</strong> = energy (J); <strong>m</strong> = mass (kg); <strong>g</strong> = 9.8 m/s² near Earth; <strong>h</strong> = height (m).',
        tip: 'Choose a zero height and measure h from it.', copy: 'U = m g h' },
      { id: 'kinetic', name: 'Kinetic energy', html: '<var>K</var> = <span class="frac"><span class="num">1</span><span class="den">2</span></span><var>m</var><var>v</var><sup>2</sup>',
        where: '<strong>K</strong> = kinetic energy (J); <strong>m</strong> = mass (kg); <strong>v</strong> = speed (m/s).',
        tip: 'Velocity is squared, so doubling speed gives four times the kinetic energy.', copy: 'K = ½ m v²' },
      { id: 'wave', name: 'Wave speed', html: '<var>v</var> = <var>f</var><var>λ</var>',
        where: '<strong>v</strong> = wave speed (m/s); <strong>f</strong> = frequency (Hz); <strong>λ</strong> = wavelength (m).',
        tip: 'Period T = 1 / f.', copy: 'v = f λ' },
      { id: 'acceleration', name: 'Acceleration', html: '<var>a</var> = <span class="frac"><span class="num"><var>v</var> − <var>u</var></span><span class="den"><var>t</var></span></span>',
        where: '<strong>a</strong> = acceleration (m/s²); <strong>v</strong> = final velocity (m/s); <strong>u</strong> = initial velocity (m/s); <strong>t</strong> = time (s).',
        tip: 'When an object moves forward and slows down, acceleration is negative.', copy: 'a = (v − u) / t' },
      { id: 'motion-v', name: 'Velocity with constant acceleration', html: '<var>v</var> = <var>u</var> + <var>a</var><var>t</var>',
        where: 'Same symbols as acceleration. Only valid when acceleration is constant.',
        tip: 'Use this when you do not know or need the displacement.', copy: 'v = u + a t' },
      { id: 'motion-s', name: 'Displacement with constant acceleration', html: '<var>s</var> = <var>u</var><var>t</var> + <span class="frac"><span class="num">1</span><span class="den">2</span></span><var>a</var><var>t</var><sup>2</sup>',
        where: '<strong>s</strong> = displacement (m); <strong>u</strong> = initial velocity (m/s); <strong>a</strong> = acceleration (m/s²); <strong>t</strong> = time (s).',
        tip: 'Only valid when acceleration is constant.', copy: 's = u t + ½ a t²' },
      { id: 'motion-v2', name: 'Velocity, acceleration and displacement', html: '<var>v</var><sup>2</sup> = <var>u</var><sup>2</sup> + 2<var>a</var><var>s</var>',
        where: '<strong>v</strong> = final velocity (m/s); <strong>u</strong> = initial velocity (m/s); <strong>a</strong> = acceleration (m/s²); <strong>s</strong> = displacement (m).',
        tip: 'No time in this equation. Useful for stopping distances.', copy: 'v² = u² + 2 a s' },
      { id: 'momentum', name: 'Momentum', html: '<var>p</var> = <var>m</var><var>v</var>',
        where: '<strong>p</strong> = momentum (kg m/s); <strong>m</strong> = mass (kg); <strong>v</strong> = velocity (m/s).',
        tip: 'In a closed system, total momentum before = total momentum after. Impulse: F Δt = Δp.', copy: 'p = m v' },
      { id: 'pressure', name: 'Pressure', html: '<var>P</var> = <span class="frac"><span class="num"><var>F</var></span><span class="den"><var>A</var></span></span>',
        where: '<strong>P</strong> = pressure (Pa = N/m²); <strong>F</strong> = force acting perpendicular to the surface (N); <strong>A</strong> = area (m²).',
        tip: 'The same force on a smaller area gives greater pressure.', copy: 'P = F / A' },
      { id: 'specific-heat', name: 'Specific heat capacity', html: '<var>Q</var> = <var>m</var><var>c</var>Δ<var>T</var>',
        where: '<strong>Q</strong> = heat gained or lost (J); <strong>m</strong> = mass (kg); <strong>c</strong> = specific heat capacity (J kg⁻¹ °C⁻¹); ΔT = temperature change (°C or K).',
        tip: 'For water, c = 4200 J kg⁻¹ °C⁻¹ (4.18 J g⁻¹ °C⁻¹).', copy: 'Q = m c ΔT' },
      { id: 'hooke', name: 'Hooke’s law', html: '<var>F</var> = <var>k</var><var>x</var>',
        where: '<strong>F</strong> = force (N); <strong>k</strong> = spring constant (N/m); <strong>x</strong> = extension or compression (m).',
        tip: 'Only applies up to the limit of proportionality.', copy: 'F = k x' },
    ],
  },
  {
    id: 'chemistry', name: 'Chemistry', short: 'Chemistry', sub: 'Moles, concentration, gases and acids.',
    formulas: [
      { id: 'moles', name: 'Amount of substance', html: '<var>n</var> = <span class="frac"><span class="num"><var>m</var></span><span class="den"><var>M</var></span></span>',
        where: '<strong>n</strong> = amount (mol); <strong>m</strong> = mass (g); <strong>M</strong> = molar mass (g/mol).',
        tip: 'Check units: mass must be in grams.', copy: 'n = m / M' },
      { id: 'concentration', name: 'Concentration', html: '<var>c</var> = <span class="frac"><span class="num"><var>n</var></span><span class="den"><var>V</var></span></span>',
        where: '<strong>c</strong> = concentration (mol/L); <strong>n</strong> = amount (mol); <strong>V</strong> = volume of solution (L).',
        tip: 'Convert mL to L before dividing.', copy: 'c = n / V' },
      { id: 'ideal-gas', name: 'Ideal gas law', html: '<var>P</var><var>V</var> = <var>n</var><var>R</var><var>T</var>',
        where: '<strong>P</strong> = pressure (Pa); <strong>V</strong> = volume (m³); <strong>n</strong> = amount (mol); <strong>T</strong> = temperature (K); <strong>R</strong> = 8.314 J mol⁻¹ K⁻¹.',
        tip: 'Temperature must be in kelvin: K = °C + 273.15.', copy: 'P V = n R T' },
      { id: 'ph', name: 'pH', html: 'pH = −log<sub>10</sub>[H<sup>+</sup>]',
        where: '[H⁺] = hydrogen ion concentration in mol/L.',
        tip: 'A change of 1 pH unit means a 10× change in [H⁺].', copy: 'pH = −log₁₀[H⁺]' },
      { id: 'dilution', name: 'Dilution', html: '<var>c</var><sub>1</sub><var>V</var><sub>1</sub> = <var>c</var><sub>2</sub><var>V</var><sub>2</sub>',
        where: '<strong>c</strong> = concentration; <strong>V</strong> = volume. Use the same units on each side.',
        tip: 'The amount of solute stays the same when you add water.', copy: 'c₁V₁ = c₂V₂' },
      { id: 'percent-yield', name: 'Percentage yield', html: 'yield = <span class="frac"><span class="num">actual</span><span class="den">theoretical</span></span> × 100%',
        where: 'Actual yield is what you get; theoretical yield is the maximum predicted by stoichiometry.',
        tip: 'Both masses must be in the same unit.', copy: 'yield = (actual / theoretical) × 100%' },
      { id: 'percent-composition', name: 'Percentage composition by mass', html: '% element = <span class="frac"><span class="num">mass of element in 1 mol</span><span class="den">molar mass of compound</span></span> × 100%',
        where: 'Find the mass of the element in one mole of the compound, then divide by the molar mass of the compound.',
        tip: 'The percentages of all elements should add to about 100%.', copy: '% element = (mass of element in 1 mol / molar mass of compound) × 100%' },
      { id: 'particles', name: 'Number of particles', html: '<var>N</var> = <var>n</var> × 6.022 × 10<sup>23</sup>',
        where: '<strong>N</strong> = number of particles (atoms, molecules or ions); <strong>n</strong> = amount (mol); Avogadro constant N<sub>A</sub> = 6.022 × 10²³ mol⁻¹.',
        tip: 'This counts particles, not mass in grams.', copy: 'N = n × 6.022 × 10²³' },
      { id: 'molar-volume', name: 'Molar volume of a gas', html: '<var>V</var> = <var>n</var><var>V</var><sub>m</sub>',
        where: '<strong>V</strong> = gas volume (L); <strong>n</strong> = amount (mol); V<sub>m</sub> = 24.8 L/mol at 25 °C and 100 kPa.',
        tip: 'At 0 °C and 100 kPa (STP), V<sub>m</sub> = 22.7 L/mol.', copy: 'V = n × V_m (24.8 L/mol at 25 °C, 100 kPa)' },
      { id: 'chem-heat', name: 'Heat in a chemical reaction', html: '<var>q</var> = <var>m</var><var>c</var>Δ<var>T</var>',
        where: '<strong>q</strong> = heat absorbed or released (J); <strong>m</strong> = mass of solution (g); <strong>c</strong> = specific heat capacity (J g⁻¹ K⁻¹, water 4.18); ΔT = temperature change (°C or K).',
        tip: 'To get kJ per mol, divide q by 1000 and by the amount in mol.', copy: 'q = m c ΔT' },
      { id: 'hess', name: 'Hess’s law', html: 'Δ<var>H</var> = ΣΔ<var>H</var><sub>f</sub>(products) − ΣΔ<var>H</var><sub>f</sub>(reactants)',
        where: 'ΔH = enthalpy change (kJ/mol); ΔH<sub>f</sub> = standard enthalpy of formation from a data table. Elements in their standard state have ΔH<sub>f</sub> = 0.',
        tip: 'Multiply each ΔH<sub>f</sub> by the coefficient in the balanced equation.', copy: 'ΔH = ΣΔH_f(products) − ΣΔH_f(reactants)' },
      { id: 'reaction-rate', name: 'Average rate of reaction', html: 'rate = <span class="frac"><span class="num">change in quantity</span><span class="den">time</span></span>',
        where: 'The quantity can be volume of gas (mL), mass lost (g) or concentration (mol/L), depending on the experiment.',
        tip: 'Typical units: mL/s, g/s or mol L⁻¹ s⁻¹.', copy: 'rate = change in quantity / time' },
      { id: 'poh', name: 'pH and pOH', html: 'pH + pOH = 14.00',
        where: 'At 25 °C: [H⁺][OH⁻] = 1.0 × 10⁻¹⁴ and pOH = −log<sub>10</sub>[OH⁻].',
        tip: 'The sum is 14.00 only at 25 °C.', copy: 'pH + pOH = 14.00 (at 25 °C)' },
      { id: 'kc', name: 'Equilibrium constant', html: '<var>K</var> = <span class="frac"><span class="num">[C]<sup>c</sup>[D]<sup>d</sup></span><span class="den">[A]<sup>a</sup>[B]<sup>b</sup></span></span>',
        where: 'For aA + bB ⇌ cC + dD. Square brackets mean equilibrium concentration in mol/L. Leave out pure solids and liquids.',
        tip: 'K > 1 favours products; K < 1 favours reactants.', copy: 'K = [C]^c [D]^d / ([A]^a [B]^b)' },
    ],
  },
  {
    id: 'electrical', name: 'Electrical', short: 'Electrical', sub: 'Ohm’s law, power, energy, cost and resistor networks.',
    formulas: [
      { id: 'el-ohm', name: 'Ohm’s law', html: '<var>V</var> = <var>I</var><var>R</var>',
        where: '<strong>V</strong> = voltage (V); <strong>I</strong> = current (A); <strong>R</strong> = resistance (Ω).',
        tip: 'Rearrange by dividing: I = V / R and R = V / I.', copy: 'V = I R' },
      { id: 'el-power-vi', name: 'Electrical power', html: '<var>P</var> = <var>V</var><var>I</var>',
        where: '<strong>P</strong> = power (W); <strong>V</strong> = voltage (V); <strong>I</strong> = current (A).',
        tip: 'Other forms: P = I²R and P = V² / R.', copy: 'P = V I' },
      { id: 'el-power-i2r', name: 'Power from current and resistance', html: '<var>P</var> = <var>I</var><sup>2</sup><var>R</var>',
        where: '<strong>P</strong> = power (W); <strong>I</strong> = current (A); <strong>R</strong> = resistance (Ω).',
        tip: 'Use when you know the current through the component.', copy: 'P = I² R' },
      { id: 'el-power-v2r', name: 'Power from voltage and resistance', html: '<var>P</var> = <span class="frac"><span class="num"><var>V</var><sup>2</sup></span><span class="den"><var>R</var></span></span>',
        where: '<strong>P</strong> = power (W); <strong>V</strong> = voltage across the component (V); <strong>R</strong> = resistance (Ω).',
        tip: 'Use when you know the voltage across the resistor.', copy: 'P = V² / R' },
      { id: 'el-charge', name: 'Electric charge', html: '<var>Q</var> = <var>I</var><var>t</var>',
        where: '<strong>Q</strong> = charge (C); <strong>I</strong> = current (A); <strong>t</strong> = time (s).',
        tip: '1 ampere-hour (Ah) = 3600 C.', copy: 'Q = I t' },
      { id: 'el-energy', name: 'Electrical energy', html: '<var>E</var> = <var>P</var><var>t</var>',
        where: '<strong>E</strong> = energy (J); <strong>P</strong> = power (W); <strong>t</strong> = time (s).',
        tip: 'In kWh: power in kW × time in hours. 1 kWh = 3.6 MJ.', copy: 'E = P t' },
      { id: 'el-cost', name: 'Cost of electricity', html: 'cost = energy (kWh) × price per kWh',
        where: 'Energy is in kilowatt-hours (kWh) and price is in dollars per kWh. If the price is in cents, divide by 100.',
        tip: 'A 2000 W heater running for 3 hours uses 2 × 3 = 6 kWh.', copy: 'cost = energy (kWh) × price per kWh' },
      { id: 'el-series', name: 'Resistors in series', html: '<var>R</var><sub>total</sub> = <var>R</var><sub>1</sub> + <var>R</var><sub>2</sub> + … + <var>R</var><sub>n</sub>',
        where: 'The current is the same through each resistor. The supply voltage equals the sum of the voltages across each resistor.',
        tip: 'Adding resistors in series always increases total resistance.', copy: 'R_total = R₁ + R₂ + … + R_n' },
      { id: 'el-parallel', name: 'Resistors in parallel', html: '<span class="frac"><span class="num">1</span><span class="den"><var>R</var><sub>total</sub></span></span> = <span class="frac"><span class="num">1</span><span class="den"><var>R</var><sub>1</sub></span></span> + <span class="frac"><span class="num">1</span><span class="den"><var>R</var><sub>2</sub></span></span> + …',
        where: 'The voltage is the same across each branch. The total current equals the sum of the branch currents.',
        tip: 'For two resistors: R = R₁R₂ / (R₁ + R₂). Total is always less than the smallest resistor.', copy: '1/R_total = 1/R₁ + 1/R₂ + …' },
      { id: 'el-divider', name: 'Voltage divider', html: '<var>V</var><sub>out</sub> = <var>V</var><sub>in</sub> × <span class="frac"><span class="num"><var>R</var><sub>2</sub></span><span class="den"><var>R</var><sub>1</sub> + <var>R</var><sub>2</sub></span></span>',
        where: '<strong>V</strong><sub>out</sub> = voltage across R₂; <strong>V</strong><sub>in</sub> = supply voltage; R₁ and R₂ are in series.',
        tip: 'R₂ is the resistor across which you measure the output.', copy: 'V_out = V_in × R₂ / (R₁ + R₂)' },
    ],
  },
  {
    id: 'business', name: 'Business & Economics', short: 'Business & Econ', sub: 'Percentage change, profit, break-even, interest and demand.',
    formulas: [
      { id: 'bus-percent', name: 'Percentage change', html: '% change = <span class="frac"><span class="num">new value − original value</span><span class="den">original value</span></span> × 100%',
        where: 'A positive result is an increase; a negative result is a decrease.',
        tip: 'Always divide by the original (starting) value.', copy: '% change = (new − old) / old × 100' },
      { id: 'bus-profit', name: 'Profit', html: 'profit = revenue − total costs',
        where: 'Revenue = price per unit × number sold. Total costs = fixed costs + variable costs.',
        tip: 'A negative profit is a loss.', copy: 'profit = revenue − total costs' },
      { id: 'bus-breakeven', name: 'Break-even point (units)', html: '<var>Q</var> = <span class="frac"><span class="num">fixed costs</span><span class="den">price per unit − variable cost per unit</span></span>',
        where: '<strong>Q</strong> = number of units to sell to break even. The bottom of the fraction is the contribution margin per unit.',
        tip: 'Break-even revenue = Q × price per unit.', copy: 'break-even units = fixed costs / (price per unit − variable cost per unit)' },
      { id: 'bus-markup', name: 'Markup', html: 'markup % = <span class="frac"><span class="num">selling price − cost price</span><span class="den">cost price</span></span> × 100%',
        where: 'Cost price is what the business paid; selling price is what the customer pays.',
        tip: 'Markup is based on cost price; margin is based on selling price.', copy: 'markup % = (selling price − cost price) / cost price × 100' },
      { id: 'bus-interest', name: 'Simple interest', html: '<var>I</var> = <var>P</var><var>r</var><var>t</var>',
        where: '<strong>I</strong> = interest ($); <strong>P</strong> = principal ($); <strong>r</strong> = yearly rate as a decimal; <strong>t</strong> = time in years.',
        tip: 'Total amount = P + I.', copy: 'I = P r t' },
      { id: 'bus-compound', name: 'Compound interest', html: '<var>A</var> = <var>P</var>(1 + <span class="frac"><span class="num"><var>r</var></span><span class="den"><var>n</var></span></span>)<sup><var>nt</var></sup>',
        where: '<strong>A</strong> = total amount; <strong>P</strong> = principal; <strong>r</strong> = annual rate as a decimal; <strong>n</strong> = compounding periods per year; <strong>t</strong> = years.',
        tip: 'For yearly compounding: A = P(1 + r)ᵗ.', copy: 'A = P(1 + r/n)^(nt)' },
      { id: 'bus-elasticity', name: 'Price elasticity of demand', html: 'PED = <span class="frac"><span class="num">% change in quantity demanded</span><span class="den">% change in price</span></span>',
        where: 'Usually written as an absolute value. PED > 1 is elastic, PED < 1 is inelastic and PED = 1 is unit elastic.',
        tip: 'Use the percentage change formula for both changes.', copy: 'PED = % change in quantity demanded / % change in price' },
      { id: 'bus-gdp', name: 'GDP (expenditure approach)', html: 'GDP = <var>C</var> + <var>I</var> + <var>G</var> + (<var>X</var> − <var>M</var>)',
        where: '<strong>C</strong> = household consumption; <strong>I</strong> = business investment; <strong>G</strong> = government spending; <strong>X</strong> = exports; <strong>M</strong> = imports.',
        tip: 'X − M is net exports.', copy: 'GDP = C + I + G + (X − M)' },
      { id: 'bus-gdp-capita', name: 'Real GDP per capita', html: 'real GDP per capita = <span class="frac"><span class="num">real GDP</span><span class="den">population</span></span>',
        where: 'Used to compare living standards over time or between countries.',
        tip: 'Use real GDP, not nominal GDP, to remove the effect of price changes.', copy: 'real GDP per capita = real GDP / population' },
    ],
  },
  {
    id: 'hpe', name: 'Health & PE', short: 'Health & PE', sub: 'Heart rate, fitness, body measures and food energy.',
    formulas: [
      { id: 'hpe-maxhr', name: 'Maximum heart rate (estimate)', html: 'HR<sub>max</sub> ≈ 220 − age',
        where: '<strong>HR</strong><sub>max</sub> = estimated maximum heart rate in beats per minute; age in years.',
        tip: 'This is an estimate only. Individual maximum heart rates vary.', copy: 'HR_max ≈ 220 − age' },
      { id: 'hpe-target', name: 'Target heart rate', html: 'target HR = HR<sub>max</sub> × intensity',
        where: 'Intensity as a decimal: 0.60 to 0.80 is a common moderate to vigorous range.',
        tip: 'Example for age 16: (220 − 16) × 0.7 = 143 beats per minute.', copy: 'target HR = HR_max × intensity' },
      { id: 'hpe-bmi', name: 'Body mass index (BMI)', html: 'BMI = <span class="frac"><span class="num">mass (kg)</span><span class="den">height (m)<sup>2</sup></span></span>',
        where: '<strong>BMI</strong> = body mass index (kg/m²); mass in kilograms; height in metres.',
        tip: 'BMI is a rough screening measure. It does not measure body fat or muscle directly.', copy: 'BMI = mass (kg) / height (m)²' },
      { id: 'hpe-1rm', name: 'Estimated one-rep max (Epley)', html: '1RM ≈ <var>w</var> × (1 + <span class="frac"><span class="num">reps</span><span class="den">30</span></span>)',
        where: '<strong>w</strong> = weight lifted (kg); reps = number of repetitions completed. Works best with 10 reps or fewer.',
        tip: 'Warm up and use a spotter before testing strength.', copy: '1RM ≈ w × (1 + reps / 30)' },
      { id: 'hpe-energy', name: 'Energy from food', html: '<var>E</var> = 17<var>m</var><sub>carb</sub> + 17<var>m</var><sub>protein</sub> + 37<var>m</var><sub>fat</sub>',
        where: '<strong>E</strong> = energy (kJ); m = mass of each nutrient in grams. Carbohydrate and protein give 17 kJ/g; fat gives 37 kJ/g.',
        tip: 'Alcohol adds about 29 kJ per gram.', copy: 'energy (kJ) = 17 × carbohydrate (g) + 17 × protein (g) + 37 × fat (g)' },
      { id: 'hpe-cardiac', name: 'Cardiac output', html: '<var>Q</var> = HR × SV',
        where: '<strong>Q</strong> = cardiac output (L/min); <strong>HR</strong> = heart rate (beats/min); <strong>SV</strong> = stroke volume (mL/beat).',
        tip: 'Convert stroke volume to litres (divide by 1000) before multiplying.', copy: 'Q = HR × SV' },
    ],
  },
];

  function sheetIds() { return new Set(SHEETS.map(s => s.id)); }
  function formulaKey(sheetId, formulaId) { return sheetId + '/' + formulaId; }
  function sanitise(raw, fallback) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const notes = {};
    const srcNotes = src.notes && typeof src.notes === 'object' && !Array.isArray(src.notes) ? src.notes : {};
    for (const sheet of SHEETS) for (const f of sheet.formulas) {
      const key = formulaKey(sheet.id, f.id);
      const v = srcNotes[key];
      if (typeof v === 'string' && v.trim()) notes[key] = v.slice(0, 300);
    }
    const sheetNotes = {};
    const srcSheets = src.sheetNotes && typeof src.sheetNotes === 'object' && !Array.isArray(src.sheetNotes) ? src.sheetNotes : {};
    for (const id of sheetIds()) {
      const v = srcSheets[id];
      if (typeof v === 'string' && v.trim()) sheetNotes[id] = v.slice(0, 300);
    }
    return { notes, sheetNotes };
  }

  function mount(root, api) {
    const $ = s => root.querySelector(s);
    const $$ = s => [...root.querySelectorAll(s)];
    const state = { sheet: SHEETS[0].id, query: '' };
    const searchEl = $('#formulaSearch');
    let noteTimer = 0;
    function saveSoon() {
      clearTimeout(noteTimer);
      noteTimer = setTimeout(() => api.save(), 250);
    }
    function renderSheetList() {
      const wrap = $('#sheetList');
      wrap.replaceChildren();
      for (const sheet of SHEETS) {
        const btn = el('button', 'sheet-btn' + (sheet.id === state.sheet ? ' active' : ''));
        btn.type = 'button';
        btn.setAttribute('aria-pressed', String(sheet.id === state.sheet));
        const sheetIcon = { physics: 'chart', chemistry: 'sparkle', science10: 'sparkle', electrical: 'bolt', business: 'chart', hpe: 'heart' }[sheet.id] || 'book';
        btn.insertAdjacentHTML('beforeend', api.iconHtml(sheetIcon));
        btn.append(el('span', '', sheet.short), el('span', 'count', String(sheet.formulas.length)));
        btn.addEventListener('click', () => {
          flushNotes();
          state.sheet = sheet.id; state.query = ''; searchEl.value = '';
          renderSheetList(); renderSheet();
        });
        wrap.append(btn);
      }
    }
    function flushNotes() {
      const box = $('#sheetNotes');
      if (!box) return;
      const cur = state.sheet;
      if (box.value.trim()) api.state.formulas.sheetNotes[cur] = box.value.slice(0, 300);
      else delete api.state.formulas.sheetNotes[cur];
      clearTimeout(noteTimer);
      api.save();
    }
    function renderSheet() {
      const sheet = SHEETS.find(s => s.id === state.sheet);
      if (!sheet) return;
      $('#sheetTitle').textContent = sheet.name;
      $('#sheetSub').textContent = sheet.sub;
      const q = state.query.trim().toLowerCase();
      const list = sheet.formulas.filter(f => !q || `${f.name} ${f.where} ${f.copy} ${f.tip || ''}`.toLowerCase().includes(q));
      $('#formulaCount').textContent = `${list.length} formula${list.length === 1 ? '' : 's'}`;
      const wrap = $('#formulaCards');
      wrap.replaceChildren();
      if (!list.length) {
        const empty = el('div', 'empty-state');
        empty.insertAdjacentHTML('beforeend', api.iconHtml('search'));
        const p = el('p', '', `No formulas match “${state.query.trim()}”.`);
        const clear = el('button', 'btn small', 'Clear search');
        clear.type = 'button';
        clear.addEventListener('click', () => { state.query = ''; searchEl.value = ''; searchEl.focus(); renderSheet(); });
        empty.append(p, clear);
        wrap.append(empty);
      } else {
        for (const f of list) {
          const card = el('article', 'card formula-card');
          const top = el('div', 'formula-top');
          const h = el('h3', '', f.name);
          const copyBtn = el('button', 'icon-action');
          copyBtn.type = 'button'; copyBtn.title = 'Copy formula';
          copyBtn.setAttribute('aria-label', `Copy formula: ${f.name}`);
          copyBtn.insertAdjacentHTML('beforeend', api.iconHtml('copy'));
          copyBtn.addEventListener('click', () => api.copy(f.copy));
          top.append(h, copyBtn);
          const box = el('div', 'formula-box');
          const fexpr = el('span', 'formula-expr');
          fexpr.innerHTML = f.html;                                   // trusted built-in formula markup
          box.append(fexpr);
          const where = el('p', 'formula-where');
          where.innerHTML = f.where;                                  // trusted built-in description
          card.append(top, box, where);
          if (f.tip) card.append(el('p', 'formula-tip', f.tip));
          const key = formulaKey(sheet.id, f.id);
          const note = document.createElement('input');
          note.type = 'text'; note.className = 'formula-note'; note.maxLength = 300;
          note.placeholder = 'Add a note for yourself…';
          note.value = api.state.formulas.notes[key] || '';
          note.setAttribute('aria-label', `Your note for ${f.name}`);
          note.addEventListener('input', () => {
            if (note.value.trim()) api.state.formulas.notes[key] = note.value.slice(0, 300);
            else delete api.state.formulas.notes[key];
            saveSoon();
          });
          card.append(note);
          wrap.append(card);
        }
      }
      const notesBox = $('#sheetNotes');
      notesBox.value = api.state.formulas.sheetNotes[sheet.id] || '';
      $('#sheetNotesLabel').textContent = `My notes for ${sheet.name}`;
    }
    searchEl.addEventListener('input', () => { state.query = searchEl.value; renderSheet(); });
    $('#sheetNotes').addEventListener('input', e => {
      const cur = state.sheet;
      if (e.target.value.trim()) api.state.formulas.sheetNotes[cur] = e.target.value.slice(0, 300);
      else delete api.state.formulas.sheetNotes[cur];
      saveSoon();
    });
    const onHide = () => { if (document.hidden) { flushNotes(); api.flush?.(); } };
    const onPageHide = () => { flushNotes(); api.flush?.(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);
    // "For your classes": sheets that match the subjects in this week's timetable.
    const SHEET_FOR_SUBJECT = [
      [/math/, ['math10', 'math11']],
      [/physic/, ['physics', 'math11']],
      [/chem/, ['chemistry', 'science10']],
      [/bio/, ['biology', 'science10']],
      [/scien/, ['science10', 'physics', 'chemistry', 'biology']],
      [/health|physical|sport|\bpe\b/, ['hpe', 'biology']],
      [/electr/, ['electrical', 'physics']],
      [/business|commerce|econom|account/, ['business']],
    ];
    const sheetForSubject = name => {
      for (const [re, ids] of SHEET_FOR_SUBJECT) {
        if (!re.test(name)) continue;
        if (ids.length > 1 && /\b(11|12|senior|vce|hsc)\b/i.test(name)) return ids[1] ?? ids[0];
        return ids[0];
      }
      return null;
    };
    const classesEl = $('#formulaClasses');
    if (classesEl && typeof getWeekEvents === 'function') {
      (async () => {
        try {
          const raw = await getWeekEvents(mondayOf(new Date()));
          const list = typeof asList === 'function' ? asList(raw) : (Array.isArray(raw) ? raw : []);
          const names = new Set();
          for (const e of list) {
            if (!e || e.allDay) continue;
            const l = typeof normalise === 'function' ? normalise(e) : e;
            const name = String(l.subject || l.subjectLongName || '').trim();
            if (name) names.add(name);
          }
          const known = sheetIds(), chosen = [];
          for (const name of names) {
            const id = sheetForSubject(name.toLowerCase());
            if (id && known.has(id) && !chosen.includes(id)) chosen.push(id);
          }
          chosen.splice(3);
          if (!chosen.length) return;
          classesEl.replaceChildren(el('span', 'formula-classes-label', 'For your classes'));
          for (const id of chosen) {
            const sheet = SHEETS.find(s => s.id === id);
            if (!sheet) continue;
            const b = el('button', 'btn small');
            b.type = 'button';
            b.textContent = sheet.short;
            b.title = `Open ${sheet.name}`;
            b.onclick = () => {
              flushNotes();
              state.sheet = sheet.id; state.query = ''; searchEl.value = '';
              renderSheetList(); renderSheet();
            };
            classesEl.append(b);
          }
          classesEl.hidden = false;
        } catch { /* timetable not available: keep the row hidden */ }
      })();
    }
    renderSheetList();
    renderSheet();
    return () => {
      clearTimeout(noteTimer);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onPageHide);
      flushNotes();
    };
  }

  return { id: 'formulas', html, mount, sanitise, SHEETS };
})();

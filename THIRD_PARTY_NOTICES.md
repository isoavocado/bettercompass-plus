# Third-party notices

## Liquid Glass Framework

The optional "Liquid glass" appearance (Settings > Liquid glass) adapts design tokens and motion ideas from
**Liquid Glass Framework** by javascript2025course-Oliver: the glass background/border/shadow/blur values and
their soft/medium/strong intensities, the light and dark glass themes, the accent palette (blue, green, pink,
orange, purple, yellow), card hover lift, accent-filled button hover, cursor-following glow, scroll parallax, and
the fade-in / bubble keyframes. The framework itself is not bundled; the values were re-implemented for this
extension's shadow-DOM interface.

Source: https://github.com/javascript2025course-Oliver/liquid-glass-framework

```
MIT License

Copyright (c) 2025 javascript2025course-Oliver

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## liquidglass (technique reference only)

The optional "Real refraction" mode (WebGL) follows the general technique shown by **ybouane/liquidglass**
(https://github.com/ybouane/liquidglass, MIT): derive a surface normal from a bevelled rounded-rectangle distance field,
bend the lookup into a background texture, split colour channels for aberration, and add Fresnel and specular light.
No code from that project is included; the shader (`content/refract-gl.js`) was written for this extension, which only
refracts its own background layer instead of rasterising the whole page.

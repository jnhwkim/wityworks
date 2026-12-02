---
title: Heat on a Surface, the Laplace–Beltrami Operator (Part 1)
category: math-stats-notes
categoryLabel: Math & Stats Notes
date: 2026-11-27
readTime: 25 min read
summary: The Laplace–Beltrami operator measures how much a function on a surface deviates from the average of its neighbors. Part 1 builds it from the surface metric, shows that its eigenfunctions form a Fourier basis on the surface, and derives the heat kernel that Heat Kernel Textures (HKTex) uses as a geodesic Gaussian.
visibility: public
---

This article introduces the Laplace–Beltrami operator (LBO) on curved surfaces, covering its geometric intuition, its definition, its discretization on triangle meshes, its anisotropic extension, and representative applications. The LBO is the core mechanism of [*Heat Kernel Textures: The Geodesic Gaussians That Do Not Splat*](https://arxiv.org/abs/2609.07557) (HKTex) <a id="ref-foti2026-intro" href="#ref-foti2026">[Foti et al., 2026]</a>, the Best Paper at ECCV 2026, and this article provides the background needed to understand that work.

> **Summary**
>
> The Laplace–Beltrami operator (LBO) measures **how much a function on a surface deviates from the average of its neighbors**. The operator depends only on the surface's *metric*, the lengths and angles measured within the surface; such quantities are called *intrinsic* and do not change when the surface is bent without stretching. Hence the LBO does not depend on any coordinate system, such as a UV map, chosen to describe the surface. Its eigenfunctions form a Fourier basis on the surface, and its exponential $e^{t\Delta}$ is heat diffusion on the surface (a Gaussian blur that follows the geometry).

*Part 1.* What the operator measures, how it is defined on a curved surface, its eigenfunctions, and the heat kernel that HKTex uses as a geodesic Gaussian.

## Table of contents
- [1. Intuition: deviation from the local average](#1-intuition-deviation-from-the-local-average)
- [2. The heat equation: diffusion driven by the Laplacian](#2-the-heat-equation-diffusion-driven-by-the-laplacian)
- [3. Moving to surfaces: the Laplace–Beltrami operator](#3-moving-to-surfaces-the-laplacebeltrami-operator)
  - [3.1 Coordinates and tangent vectors](#31-coordinates-and-tangent-vectors)
  - [3.2 The metric: how coordinates are converted into lengths](#32-the-metric-how-coordinates-are-converted-into-lengths)
  - [3.3 The gradient: why the inverse metric appears](#33-the-gradient-why-the-inverse-metric-appears)
  - [3.4 The divergence](#34-the-divergence)
  - [3.5 The Laplace–Beltrami operator](#35-the-laplacebeltrami-operator)
- [4. Eigenfunctions: a Fourier basis on the surface](#4-eigenfunctions-a-fourier-basis-on-the-surface)
  - [4.1 Eigenfunctions and spectrum](#41-eigenfunctions-and-spectrum)
  - [4.2 Properties used later](#42-properties-used-later)
- [5. The heat kernel: a Gaussian on the surface](#5-the-heat-kernel-a-gaussian-on-the-surface)
  - [5.1 Why heat decays each eigen-component by $e^{-\lambda_kt}$](#51-why-heat-decays-each-eigen-component-by-e-lambda-kt)
  - [5.2 The heat kernel](#52-the-heat-kernel)
  - [5.3 Relation to the Gaussian](#53-relation-to-the-gaussian)
  - [5.4 Heat kernel versus Gaussian kernel](#54-heat-kernel-versus-gaussian-kernel)
- [References](#references)

## 1. Intuition: deviation from the local average

Consider a one-dimensional function $f(x)$. If the value at a point is **above** the average of its two neighbors, the point is a local peak; if it is **below**, the point is a local dip. This difference is expressed by the second derivative:

$$
\begin{aligned}\frac{f(x+h)+f(x-h)}{2}-f(x)&=\frac{\big[f(x+h)-f(x)\big]-\big[f(x)-f(x-h)\big]}{2}\\[4pt]&\approx\frac{h\,f'\big(x+\frac{h}{2}\big)-h\,f'\big(x-\frac{h}{2}\big)}{2}\;\approx\;\frac{h^2}{2}\,f''(x)\end{aligned}\tag{1}
$$

The numerator is $h$ times the change of slope over a distance $h$, which is approximately $h^2f''(x)$. A straight line has the same slope on both sides and therefore lies exactly on the average of its neighbors. Thus $f''$ is negative at peaks and positive in valleys ([Figure 1](#figure-1)).

<figure class="post-illustration" id="figure-1">
  <img src="/static/img/blog/lbo-fig01.svg" alt="A function f(x) with a marked peak and valley, and its second derivative below: negative at the peak, positive at the valley" loading="lazy">
  <figcaption>Figure 1. A function and its second derivative: negative at peaks, positive in valleys.</figcaption>
</figure>

In higher-dimensional Euclidean space, the **Laplacian** sums the second derivatives along every axis:

$$
\Delta f=\sum_{i=1}^{n}\frac{\partial^2 f}{\partial x_i^2}=\nabla\!\cdot\!\nabla f\quad(\text{the divergence of the gradient})\tag{2}
$$

For a twice-differentiable $f$, the Laplacian is *isotropic*: it treats all directions alike, so its value does not depend on how the axes are oriented. Each second derivative depends on the axes, but their sum does not. Its discrete grid analogue is the Laplacian filter used for edge detection in image processing.

## 2. The heat equation: diffusion driven by the Laplacian

Consider a localized hot spot on a metal plate: heat spreads until the temperature profile becomes smooth. Let $u(\mathbf{x},t)$ denote the temperature at position $\mathbf{x}$ and time $t$. The heat equation links the rate of change in time to the spatial profile:

$$
\frac{\partial u}{\partial t}=\Delta u,\qquad u(\cdot,0)=u_0.\tag{3}
$$

Heat flows from hot to cold, and the more a point differs from its surroundings, the faster its temperature changes. Thus the rate of change $\partial u/\partial t$ is proportional to the deviation from the neighbor average, which by [Section 1](#1-intuition-deviation-from-the-local-average) is proportional to $\Delta u$. The constant of proportionality depends only on the material and on the unit in which time is measured, so we choose the unit of time that makes it 1. Hence a point that is hotter than its neighbors ($\Delta u\lt 0$) cools, a point that is colder ($\Delta u>0$) warms, and the profile becomes smoother over time. Because the equation prescribes only how the temperature changes, the starting temperature $u_0$ at $t=0$ must also be given; together they determine the solution uniquely.

If all heat initially sits at a single point $\mathbf{y}$ ($u_0$ is the Dirac delta at $\mathbf{y}$), the solution $u$ in Euclidean space $\mathbb{R}^n$ is the familiar **Gaussian**. Since it depends on the source $\mathbf{y}$ as well, we give it its own name, the **heat kernel** $h_t(\mathbf{x},\mathbf{y})$:

$$
u(\mathbf{x},t)=h_t(\mathbf{x},\mathbf{y})=(4\pi t)^{-n/2}\exp\!\Big(-\frac{\lVert \mathbf{x}-\mathbf{y}\rVert^2}{4t}\Big).\tag{4}
$$

Its integral equals 1 for every $t$ (heat is conserved), and $t$ acts as both time and blur size: the variance is $2t$ per axis. The “Gaussians” in 3D Gaussian Splatting <a id="ref-kerbl2023-2" href="#ref-kerbl2023">[Kerbl et al., 2023]</a> are functions of the same form, generalized to an arbitrary (anisotropic) covariance matrix and without the normalizing constant. Heat Kernel Textures (HKTex) transfers this construction **onto the surface**.

## 3. Moving to surfaces: the Laplace–Beltrami operator

On a surface $M$ we cannot sum second derivatives along coordinate axes, because a surface has no global axes and motion along it follows curved paths. Instead, we generalize the form $\Delta=\nabla\cdot\nabla$ ("divergence of the gradient"). This requires three ingredients, which are developed step by step below: (i) a rule for measuring lengths and angles on the surface (the *metric*), (ii) the gradient, i.e. the direction of steepest ascent *as measured with that rule*, and (iii) the divergence, i.e. net outflow per unit area, with area measured by the same rule. The result is

$$
\Delta_M f=\operatorname{div}_M\!\big(\nabla_M f\big)\tag{5}
$$

We write $\operatorname{div}_M$ rather than $\nabla_M\cdot$ because on a surface the divergence is not a literal dot product with $\nabla_M$: as [Section 3.4](#34-the-divergence) shows, it also involves the factor $\sqrt{|\mathbf{G}|}$ that accounts for how the area of a coordinate cell varies from point to point.

### 3.1 Coordinates and tangent vectors

Locally, a surface $M\subset\mathbb{R}^3$ is described by a parametrization $\mathbf{X}:U\subset\mathbb{R}^2\to\mathbb{R}^3$, $(u^1,u^2)\mapsto \mathbf{X}(u^1,u^2)$. The numbers $u^1,u^2$ are **coordinates on the surface** (for a sphere: latitude and longitude); the superscript is an index, not a power. The two vectors

$$
\mathbf{X}_1=\frac{\partial \mathbf{X}}{\partial u^1},\qquad \mathbf{X}_2=\frac{\partial \mathbf{X}}{\partial u^2}\tag{6}
$$

are tangent to the surface and span the tangent plane at each point. In general they are neither orthogonal nor of unit length. Every tangent vector can be written as $\mathbf{v}=v^1\mathbf{X}_1+v^2\mathbf{X}_2$, where the column vector $[\mathbf{v}]:=(v^1,v^2)^\top\in\mathbb{R}^2$ collects its *coordinate components*.

### 3.2 The metric: how coordinates are converted into lengths

Coordinate components alone do not determine lengths. On a sphere, a step of $0.4$ rad in longitude covers a different physical distance at the equator than near a pole ([Figure 2](#figure-2)). The missing information is the **metric**, which gives the inner product of two tangent vectors $\mathbf{v},\mathbf{w}$ in terms of their coordinate components:

$$
\langle \mathbf{v},\mathbf{w}\rangle_{\mathbf{G}}=\sum_{i,j=1}^{2}g_{ij}\,v^i w^j=[\mathbf{v}]^\top\mathbf{G}\,[\mathbf{w}],\qquad g_{ij}:=\mathbf{X}_i\cdot \mathbf{X}_j\tag{7}
$$

The subscript $\mathbf{G}$ indicates that the inner product is computed from the coordinate components with the metric; its value equals the ordinary dot product $\mathbf{v}\cdot\mathbf{w}$ of the two tangent vectors in $\mathbb{R}^3$. Here $i,j\in\{1,2\}$ index the **coordinate directions** $u^1,u^2$. The symbol $g_{ij}$ denotes the $(i,j)$ *entry* of the symmetric positive-definite $2\times2$ matrix $\mathbf{G}=(g_{ij})$, which we call the **metric**. Since the tangent vectors $\mathbf{X}_i$ change from point to point, so do the entries $g_{ij}$, that is, $\mathbf{G}=\mathbf{G}(u)$; for brevity, we omit the argument $u$ and simply write $\mathbf{G}$ and $g_{ij}$. In matrix form, $\mathbf{G}=\mathbf{J}^\top \mathbf{J}$, where $\mathbf{J}=[\mathbf{X}_1\;\mathbf{X}_2]\in\mathbb{R}^{3\times2}$ is the Jacobian of the parametrization. Since $\mathbf{v}=\mathbf{J}[\mathbf{v}]$, this gives $[\mathbf{v}]^\top\mathbf{G}\,[\mathbf{w}]=(\mathbf{J}[\mathbf{v}])^\top(\mathbf{J}[\mathbf{w}])=\mathbf{v}\cdot\mathbf{w}$. Two further objects derived from $\mathbf{G}$ are used below: the determinant $|\mathbf{G}|:=\det\mathbf{G}$, and the inverse matrix $\mathbf{G}^{-1}$, whose entries are written with *upper* indices,

$$
\mathbf{G}^{-1}=(g^{ij}),\qquad \mathbf{G}^{-1}\mathbf{G}=\mathbf{I}.\tag{8}
$$

Differential geometry texts usually write the metric in lowercase, as $g$, and its determinant as $|g|$; we keep the matrix notation $\mathbf{G}$ and $|\mathbf{G}|$ throughout.

<figure class="post-illustration" id="figure-2">
  <img src="/static/img/blog/lbo-fig02.svg" alt="Two equal-size coordinate patches A and B in the (theta, phi) grid, mapped onto a sphere where patch B near the pole is much narrower" loading="lazy">
  <figcaption>Figure 2. Two patches of equal coordinate size $d\theta=d\varphi=0.4$ (left) have different physical sizes on the sphere (right). The vectors $\mathbf{X}_\theta$ and $\mathbf{X}_\varphi$ are the coordinate tangent vectors at the center of patch B; $\mathbf{X}_\varphi$ is shorter near the pole because $\lVert \mathbf{X}_\varphi\rVert=\sin\theta$.</figcaption>
</figure>

**How a matrix can describe geodesics.** The matrix $\mathbf{G}$ does not store geodesics explicitly; it is the rule for measuring lengths, and every length-related quantity, including geodesics, is derived from it:

- the length of a tangent vector: $\lVert \mathbf{v}\rVert_{\mathbf{G}}^2=\langle\mathbf{v},\mathbf{v}\rangle_{\mathbf{G}}=[\mathbf{v}]^\top\mathbf{G}\,[\mathbf{v}]$;
- the length of a curve $t\mapsto u(t)=\big(u^1(t),u^2(t)\big)$: $L=\int\sqrt{\dot u^\top\mathbf{G}(u(t))\,\dot u}\;dt$, where $\dot u=du/dt=(\dot u^1,\dot u^2)^\top$ is the rate of change of the coordinates along the curve, so that $\mathbf{J}\dot u$ is the velocity vector and the integrand is its length (proved in the box below this list);
- the distance $d_M(x,y)$: the minimum of $L$ over all curves from $x$ to $y$; a **geodesic** is a curve that locally minimizes $L$, the analogue of a straight line on the surface;
- the area element: $dA=\sqrt{|\mathbf{G}|}\,du^1du^2$, since $\sqrt{|\mathbf{G}|}$ is the area of the parallelogram spanned by $\mathbf{X}_1$ and $\mathbf{X}_2$.

> **Proof: the length of a curve**
>
> The curve $t\mapsto u(t)$ in coordinates traces the space curve $\boldsymbol{\gamma}(t)=\mathbf{X}\big(u(t)\big)\in\mathbb{R}^3$ on the surface. Its length is the ordinary arc length $L=\int\lVert\dot{\boldsymbol{\gamma}}(t)\rVert\,dt$, the limit of the lengths $\sum_k\lVert\boldsymbol{\gamma}(t_{k+1})-\boldsymbol{\gamma}(t_k)\rVert\approx\sum_k\lVert\dot{\boldsymbol{\gamma}}(t_k)\rVert\,\Delta t$ of inscribed polygons. By the chain rule, the velocity is
>
> $$
\dot{\boldsymbol{\gamma}}(t)=\sum_i\frac{\partial\mathbf{X}}{\partial u^i}\,\frac{du^i}{dt}=\sum_i\dot u^i\,\mathbf{X}_i=\mathbf{J}\dot u,
$$
>
> so its squared length is
>
> $$
\lVert\dot{\boldsymbol{\gamma}}\rVert^2=\Big(\sum_i\dot u^i\mathbf{X}_i\Big)\cdot\Big(\sum_j\dot u^j\mathbf{X}_j\Big)=\sum_{i,j}\dot u^i\dot u^j\,\mathbf{X}_i\cdot\mathbf{X}_j=\sum_{i,j}g_{ij}\,\dot u^i\dot u^j=\dot u^\top\mathbf{G}\,\dot u.
$$
>
> Taking the square root and integrating over $t$ gives the formula for $L$. ∎

The three-dimensional vectors $\mathbf{X}_i$, which change when the surface is moved or bent in space, enter only through the dot products $g_{ij}$, which is why the length of every curve, and hence every distance and geodesic, is determined by $\mathbf{G}$ alone.

Since $\Delta_M$ is built from $\mathbf{G}$ alone, it is intrinsic as well: it does not change when the surface is bent without stretching ([Section 4.2](#42-properties-used-later)). For a triangle mesh, the intrinsic data are the edge lengths.

**Example (unit sphere).** Take $\mathbf{X}(\theta,\varphi)=(\sin\theta\cos\varphi,\ \sin\theta\sin\varphi,\ \cos\theta)$ with $\theta\in(0,\pi)$. Then

$$
\mathbf{J}=[\mathbf{X}_\theta\;\mathbf{X}_\varphi]=\begin{pmatrix}\cos\theta\cos\varphi&-\sin\theta\sin\varphi\\ \cos\theta\sin\varphi&\sin\theta\cos\varphi\\ -\sin\theta&0\end{pmatrix},\tag{9}
$$

and the entries of $\mathbf{G}=\mathbf{J}^\top\mathbf{J}$ are the inner products of its columns: $\mathbf{X}_\theta\!\cdot\!\mathbf{X}_\theta=\cos^2\theta+\sin^2\theta=1$, $\mathbf{X}_\varphi\!\cdot\!\mathbf{X}_\varphi=\sin^2\theta$, $\mathbf{X}_\theta\!\cdot\!\mathbf{X}_\varphi=0$. Hence

$$
\mathbf{G}=\begin{pmatrix}1&0\\0&\sin^2\theta\end{pmatrix},\qquad |\mathbf{G}|=\sin^2\theta,\qquad \mathbf{G}^{-1}=\begin{pmatrix}1&0\\0&1/\sin^2\theta\end{pmatrix}.\tag{10}
$$

A step $d\theta$ always moves a distance $d\theta$, whereas a step $d\varphi$ moves a distance $\sin\theta\,d\varphi$, because circles of latitude shrink toward the poles.

### 3.3 The gradient: why the inverse metric appears

In flat space the gradient is simply the vector of partial derivatives. On a surface this fails, because the partial derivatives $\partial_if:=\partial f/\partial u^i$ (the subscript names the variable of differentiation; likewise $\partial_\theta f=\partial f/\partial\theta$ and $\partial_tu=\partial u/\partial t$) measure the change of $f$ per unit *coordinate* step, and a unit coordinate step has different physical lengths at different places ([Figure 2](#figure-2)). The gradient must instead point in the direction of steepest ascent *measured in physical length*. Its coordinate expression is derived in four steps.

**Step 1: the rate of change along a direction.** Suppose a point moves on the surface along a curve with coordinates $u(t)=(u^1(t),u^2(t))$. Its velocity is the tangent vector $\mathbf{v}=\dot u^1\mathbf{X}_1+\dot u^2\mathbf{X}_2=\mathbf{J}\dot u$ ([Figure 3](#figure-3)). Comparing with $\mathbf{v}=\mathbf{J}[\mathbf{v}]$ ([Section 3.2](#32-the-metric-how-coordinates-are-converted-into-lengths)), its coordinate components are $[\mathbf{v}]=\dot u$. Let $\mathbf{s}:=(\partial_1f,\partial_2f)^\top$ be the column vector of partial derivatives. By the chain rule, the rate of change of $f$ along the curve is

$$
\frac{d}{dt}f\big(u(t)\big)=\sum_i\frac{\partial f}{\partial u^i}\,\frac{du^i}{dt}=\mathbf{s}^\top\dot u=\mathbf{s}^\top[\mathbf{v}]=:df(\mathbf{v}).\tag{11}
$$

This depends only on the velocity $\mathbf{v}$ and not on the particular curve. The map $df$, the *differential* of $f$, takes a tangent vector $\mathbf{v}$ and returns the rate of change of $f$ in the direction $\mathbf{v}$. In matrix form, $df(\mathbf{v})=\mathbf{s}^\top[\mathbf{v}]$ is the row vector of partial derivatives times the components of $\mathbf{v}$; in one dimension this is simply $f'(x)\,v$.

<figure class="post-illustration" id="figure-3">
  <img src="/static/img/blog/lbo-fig03.svg" alt="Tangent plane at a point p on a curved surface, spanned by X1 and X2, with a tangent vector v along a curve and the normal n pointing out of the plane" loading="lazy">
  <figcaption>Figure 3. A tangent vector $\mathbf{v}$ at a point $p$ lies in the tangent plane of the surface, spanned by $\mathbf{X}_1$ and $\mathbf{X}_2$; here $\mathbf{v}$ is the velocity of a curve $u(t)$ on the surface through $p$. The normal $\mathbf{n}$ is not a tangent direction. The gradient $\nabla f$ is sought among the vectors of this plane.</figcaption>
</figure>

**Step 2: definition.** “Direction of steepest ascent” describes the gradient but does not tell us how to compute it. Instead, we characterize it by a property that can be written as an equation: its inner product with any direction should give the rate of change of $f$ in that direction. The gradient $\nabla f$ is thus defined as the vector in the tangent plane at the point ([Section 3.1](#31-coordinates-and-tangent-vectors), [Figure 3](#figure-3)) such that

$$
\langle\nabla f,\mathbf{v}\rangle_{\mathbf{G}}=df(\mathbf{v})\qquad\text{for every tangent vector }\mathbf{v}.\tag{12}
$$

The two sides of (12) compute the same number, the rate of change of $f$ along $\mathbf{v}$, in two different ways. The right side is the chain rule of Step 1: it uses only the coordinates and involves no metric. The left side is a geometric inner product, namely the ordinary dot product in $\mathbb{R}^3$ of the tangent vectors $\nabla f$ and $\mathbf{v}$, computed from their coordinate components with the $2\times2$ matrix $\mathbf{G}$ ([Section 3.2](#32-the-metric-how-coordinates-are-converted-into-lengths)). This is where the metric enters.

Here $\mathbf{v}$ is an arbitrary test direction, not the gradient itself; requiring (12) for every $\mathbf{v}$ determines $\nabla f$ uniquely, both its direction and its length. Since both sides are linear in $\mathbf{v}$, it suffices to require (12) for the two basis vectors $\mathbf{X}_1,\mathbf{X}_2$, which gives two equations for the two unknown components of $\nabla f$; Steps 3 and 4 solve them explicitly. The box below shows that $\nabla f$, defined in this way, indeed points in the direction of steepest ascent.

> **Proof: the gradient points in the direction of steepest ascent**
>
> By Step 1, $df(\mathbf{v})$ is the rate of change of $f$ when moving in the direction $\mathbf{v}$. To compare directions fairly, consider unit vectors, $\lVert\mathbf{v}\rVert_{\mathbf{G}}=1$, where lengths are measured with the metric. The direction of steepest ascent is then the unit vector $\mathbf{v}$ that maximizes $df(\mathbf{v})$, and the maximum value is the steepest slope. By the definition (12) and the Cauchy–Schwarz inequality,
>
> $$
df(\mathbf{v})=\langle\nabla f,\mathbf{v}\rangle_{\mathbf{G}}=\lVert\nabla f\rVert_{\mathbf{G}}\,\lVert\mathbf{v}\rVert_{\mathbf{G}}\cos\alpha=\lVert\nabla f\rVert_{\mathbf{G}}\cos\alpha\;\le\;\lVert\nabla f\rVert_{\mathbf{G}},
$$
>
> where $\alpha$ is the angle between $\mathbf{v}$ and $\nabla f$, also measured with the metric. This argument does not assume anything about $\nabla f$ beyond (12), which holds for every $\mathbf{v}$; so the inequality is an upper bound on the slope in *every* direction. The bound is also attained, so it is the exact maximum rather than an overestimate: if $\nabla f\neq0$, the unit vector $\mathbf{v}^*=\nabla f/\lVert\nabla f\rVert_{\mathbf{G}}$ lies in the tangent plane, and for it (12) gives $df(\mathbf{v}^*)=\langle\nabla f,\nabla f\rangle_{\mathbf{G}}/\lVert\nabla f\rVert_{\mathbf{G}}=\lVert\nabla f\rVert_{\mathbf{G}}$. Equality holds exactly when $\cos\alpha=1$, so $\mathbf{v}^*$ is the only maximizing direction. Hence $\nabla f$ points in the direction of steepest ascent, and its length $\lVert\nabla f\rVert_{\mathbf{G}}$ is the steepest slope. (If $\nabla f=0$, then $df(\mathbf{v})=0$ for every $\mathbf{v}$: the point is flat to first order, as at a peak, a valley, or a saddle point; which of these it is depends on second derivatives, which the gradient does not see.) At the other extreme, for a direction $\mathbf{v}$ perpendicular to $\nabla f$ ($\alpha=90^\circ$), $df(\mathbf{v})=0$: moving along a level curve of $f$ does not change its value. ∎

**Step 3: write both sides in components.** Let $[\nabla f]=\big((\nabla f)^1,(\nabla f)^2\big)^\top$ be the unknown components of $\nabla f$ in the basis $\mathbf{X}_1,\mathbf{X}_2$, and let $\mathbf{s}$ be the vector of partial derivatives from Step 1. By the definition of the metric in [Section 3.2](#32-the-metric-how-coordinates-are-converted-into-lengths) and by (11), the left and right sides of the defining identity are

$$
\begin{aligned}\langle\nabla f,\mathbf{v}\rangle_{\mathbf{G}}&=\sum_{i,j}g_{ij}\,(\nabla f)^i\,v^j=[\nabla f]^\top\mathbf{G}\,[\mathbf{v}],\\[4pt]df(\mathbf{v})&=\sum_i\partial_if\,v^i=\mathbf{s}^\top[\mathbf{v}].\end{aligned}\tag{13}
$$

The defining identity therefore reads $[\nabla f]^\top\mathbf{G}\,[\mathbf{v}]=\mathbf{s}^\top[\mathbf{v}]$. Since $\mathbf{G}$ is symmetric, $[\nabla f]^\top\mathbf{G}=(\mathbf{G}[\nabla f])^\top$, so this is $(\mathbf{G}[\nabla f]-\mathbf{s})^\top[\mathbf{v}]=0$.

**Step 4: solve.** The identity $(\mathbf{G}[\nabla f]-\mathbf{s})^\top[\mathbf{v}]=0$ holds for all $[\mathbf{v}]\in\mathbb{R}^2$, hence $\mathbf{G}[\nabla f]=\mathbf{s}$. The matrix $\mathbf{G}$ is invertible because it is positive definite, so $[\nabla f]=\mathbf{G}^{-1}\mathbf{s}$. With the entries $g^{ij}$ of $\mathbf{G}^{-1}$, this reads

$$
(\nabla f)^k=\sum_jg^{kj}\,\partial_jf,\qquad\textit{i.e.}\qquad\nabla f=\sum_k\Big(\sum_jg^{kj}\,\partial_jf\Big)\mathbf{X}_k.\tag{14}
$$

In matrix form, $[\nabla f]=\mathbf{G}^{-1}\mathbf{s}\in\mathbb{R}^2$ are the coordinate components, and $\nabla f=\mathbf{J}[\nabla f]=\mathbf{J}\mathbf{G}^{-1}\mathbf{s}\in\mathbb{R}^3$ is the tangent vector itself. The vector of partial derivatives $\mathbf{s}$ is thus not the component vector of the gradient: it is the gradient of $f$ regarded as a function on the flat coordinate plane, and the two agree only when $\mathbf{G}=\mathbf{I}$. The inverse metric $\mathbf{G}^{-1}$ converts one into the other. The equivalent form $\mathbf{G}[\nabla f]=\mathbf{s}$, in components $\sum_jg_{ij}(\nabla f)^j=\partial_if$, is the one used in the derivation in [Section 3.4](#34-the-divergence).

**Check on the sphere.** With $\mathbf{G}^{-1}=\operatorname{diag}(1,1/\sin^2\theta)$ we obtain $\nabla f=\partial_\theta f\,\mathbf{X}_\theta+\frac{\partial_\varphi f}{\sin^2\theta}\,\mathbf{X}_\varphi$. The two parts are orthogonal. Their lengths are $|\partial_\theta f|$ (because $\lVert \mathbf{X}_\theta\rVert=1$) and $\frac{|\partial_\varphi f|}{\sin^2\theta}\cdot\sin\theta=\frac{|\partial_\varphi f|}{\sin\theta}$ (because $\lVert \mathbf{X}_\varphi\rVert=\sin\theta$). The second value is the correct physical rate of change along a circle of latitude: moving a physical distance $s$ along it changes $\varphi$ by $s/\sin\theta$, so $f$ changes at the rate $\partial_\varphi f/\sin\theta$ per unit length. The same computation in the plane with polar coordinates ($\mathbf{G}=\operatorname{diag}(1,r^2)$) gives the familiar $\nabla f=\partial_rf\,\hat{\mathbf{e}}_r+\frac1r\partial_\varphi f\,\hat{\mathbf{e}}_\varphi$.

Having seen where the metric enters, from here on we drop the subscript: $\langle\cdot,\cdot\rangle$ and $\lVert\cdot\rVert$ denote $\langle\cdot,\cdot\rangle_{\mathbf{G}}$ and $\lVert\cdot\rVert_{\mathbf{G}}$.

### 3.4 The divergence

In the plane, the divergence of a vector field $\mathbf{V}=(V^1,V^2)$ is $\operatorname{div}\mathbf{V}=\partial_1V^1+\partial_2V^2$; it measures the net outflow of $\mathbf{V}$ per unit area. On a surface, a tangent vector field $\mathbf{V}=\sum_iV^i\mathbf{X}_i$ assigns a tangent vector to every point, and its divergence must account for the fact that the area of a coordinate cell, $\sqrt{|\mathbf{G}|}\,du^1du^2$, varies from point to point. For the purposes of this article, two facts about it suffice. Their derivation is given in the box below and can be skipped on a first reading.

The first fact is the integration-by-parts identity, which holds for every smooth function $h$ that is zero near the boundary of the region considered (on a closed surface, for every smooth $h$); such functions are called *test functions*:

$$
\int_M(\operatorname{div}\mathbf{V})\,h\,dA=-\int_M\langle \mathbf{V},\nabla h\rangle\,dA.\tag{15}
$$

The second fact is the coordinate expression, which contains the area factor $\sqrt{|\mathbf{G}|}$:

$$
\operatorname{div}\mathbf{V}=\frac{1}{\sqrt{|\mathbf{G}|}}\sum_i\partial_i\!\big(\sqrt{|\mathbf{G}|}\,V^i\big).\tag{16}
$$

> **Derivation (optional): the idea**
>
> *Step 1 (the identity in the plane).* Integrate the product rule $\operatorname{div}(h\mathbf{V})=h\operatorname{div}\mathbf{V}+\langle\nabla h,\mathbf{V}\rangle$ (in components, $\sum_i\partial_i(hV^i)=h\sum_i\partial_iV^i+\sum_i(\partial_ih)V^i$) over a region. By the divergence theorem, the integral of a divergence equals the flux through the boundary, which is zero because $h$ vanishes there. What remains is the identity (15).  
> *Step 2 (turning it into a definition).* On a surface the planar formula for $\operatorname{div}$ is not available, but the right-hand side of (15) uses only the inner product, the gradient, and the area element, which are all defined on the surface. So we define $\operatorname{div}\mathbf{V}$ as the function that satisfies (15) for every test function $h$. This is the same strategy as for the gradient in (12): a quantity is defined by how it pairs with every probe.  
> *Step 3 (the coordinate expression).* In coordinates, $dA=\sqrt{|\mathbf{G}|}\,du^1du^2$ and $\langle\mathbf{V},\nabla h\rangle=\sum_iV^i\partial_ih$. Integrating by parts in the coordinates moves the derivative from $h$ onto $\sqrt{|\mathbf{G}|}\,V^i$, and dividing by the area factor $\sqrt{|\mathbf{G}|}$ gives (16). ∎

### 3.5 The Laplace–Beltrami operator

The Laplace–Beltrami operator is the divergence of the gradient, so both facts of [Section 3.4](#34-the-divergence) can be applied with $\mathbf{V}=\nabla f$. Inserting the gradient components $(\nabla f)^i=\sum_jg^{ij}\partial_jf$ into the coordinate expression (16) gives

$$
\boxed{\;\Delta_Mf=\operatorname{div}(\nabla f)=\frac{1}{\sqrt{|\mathbf{G}|}}\sum_{i,j}\partial_i\!\Big(\sqrt{|\mathbf{G}|}\,g^{ij}\,\partial_jf\Big)\;}\tag{17}
$$

Inserting $\mathbf{V}=\nabla f$ into the identity (15) gives the **weak form**:

$$
\int_M h\,\Delta_Mf\,dA=-\int_M\langle\nabla h,\nabla f\rangle\,dA\qquad\text{for all test functions }h.\tag{18}
$$

The two forms play different roles. The coordinate formula is convenient for computing by hand on simple surfaces; for example, with the sphere metric of [Section 3.2](#32-the-metric-how-coordinates-are-converted-into-lengths) it gives the familiar spherical Laplacian $\Delta_{S^2}f=\frac{1}{\sin\theta}\partial_\theta(\sin\theta\,\partial_\theta f)+\frac{1}{\sin^2\theta}\partial_\varphi^2f$. The weak form refers to no coordinates and involves only first derivatives; it is the form that Section 6 discretizes into the mesh matrices $\mathbf{W}$ and $\mathbf{M}$, on which HKTex is built. Two sanity checks of the coordinate formula:

- **Flat plane, Cartesian coordinates.** $\mathbf{G}=\mathbf{I}$, so $|\mathbf{G}|=1$ and $\Delta=\partial_1^2+\partial_2^2$.
- **Flat plane, polar coordinates.** $\mathbf{G}=\operatorname{diag}(1,r^2)$, so $\sqrt{|\mathbf{G}|}=r$ and $\Delta f=\frac1r\partial_r(r\,\partial_rf)+\frac1{r^2}\partial_\varphi^2f$, the familiar polar Laplacian. The same function $\Delta f$ is obtained in both coordinate systems, which illustrates coordinate independence.

> **Sign convention**
>
> Taking $h=f$ in the weak form (18) gives $\int_Mf\,\Delta f\,dA=-\int_M\lVert\nabla f\rVert^2dA\le0$ for every $f$. In this sense the operator $\Delta$ is *negative semi-definite*, just as a symmetric matrix $\mathbf{A}$ is when $\mathbf{x}^\top\mathbf{A}\mathbf{x}\le0$ for every $\mathbf{x}$; the integral $\int_Mf\,\Delta f\,dA$ plays the role of $\mathbf{x}^\top\mathbf{A}\mathbf{x}$. Math texts work with $\Delta$ itself, whereas graphics and geometry-processing papers often work with $L=-\Delta$, which is positive semi-definite. This article follows the math convention and keeps $\Delta$. The mesh matrix $\mathbf{W}$ of Section 6 (the stiffness matrix) discretizes $\int_M\langle\nabla h,\nabla f\rangle\,dA$ without the minus sign, so it is positive semi-definite and corresponds to $-\Delta$. The non-negative quantity $\int_M\lVert\nabla f\rVert^2dA$ returns in [Section 4.2](#42-properties-used-later) as the Dirichlet energy. When consulting the literature, the placement of the sign (e.g., in $e^{-tL}$) should be checked first.

## 4. Eigenfunctions: a Fourier basis on the surface

### 4.1 Eigenfunctions and spectrum

A function $\phi$ on the surface is an *eigenfunction* of $-\Delta_M$ with *eigenvalue* $\lambda$ if the operator only rescales it:

$$
-\Delta_M\,\phi_k=\lambda_k\,\phi_k,\qquad 0=\lambda_0\le\lambda_1\le\lambda_2\le\cdots\tag{19}
$$

This is the analogue of $\mathbf{A}\mathbf{v}=\lambda\mathbf{v}$ for a matrix, and on a mesh it becomes exactly a matrix eigenproblem (Section 6.4). The list of all eigenvalues is called the *spectrum*, and the number of independent eigenfunctions that share an eigenvalue is its *multiplicity*.

**Example: the circle.** On a circle of circumference $2\pi$ with coordinate $x$, the Laplacian is $d^2/dx^2$, and $-\frac{d^2}{dx^2}\cos kx=k^2\cos kx$ (likewise for $\sin kx$). The eigenfunctions are $\cos kx$ and $\sin kx$ with eigenvalues $\lambda=k^2$, and expanding a function in them is the Fourier series. The eigenfunctions of $\Delta_M$ generalize this Fourier basis to an arbitrary surface.

**Example: the sphere.** On the unit sphere the eigenvalues are $\ell(\ell+1)$ for $\ell=0,1,2,\dots$, each with multiplicity $2\ell+1$; the eigenfunctions are the spherical harmonics, for example the coordinate functions $x,y,z$ for $\ell=1$. On a sphere mesh with about 10,000 vertices, the computed eigenvalues are $0$, three values $\approx2.000$, five values $\approx5.998$, and seven values $\approx11.989$, in agreement with $\ell(\ell+1)=2,6,12$; [Figure 4](#figure-4) shows one computed eigenfunction for each of $\ell=1,2,3$. Multiplicity has a practical consequence: when an eigenvalue is repeated, any rotation within its eigenspace gives an equally valid set of eigenfunctions, so a numerical solver returns an arbitrary one. This is why HKTex has to align eigenbases that are computed separately (Section 7.4).

<figure class="post-illustration" id="figure-4">
  <img src="/static/img/blog/lbo-fig04.svg" alt="Three spheres colored red and blue by LBO eigenfunctions for l = 1, 2, 3, with more sign changes as l grows" loading="lazy">
  <figcaption>Figure 4. LBO eigenfunctions computed on the unit-sphere mesh (about 10k vertices), one for each of $\ell=1,2,3$; red and blue indicate opposite signs. The number of nodal lines grows with $\ell$.</figcaption>
</figure>

### 4.2 Properties used later

**Orthogonality and expansion.** On a closed surface the weak form (18) is symmetric in $f$ and $h$: $\int_M h\,\Delta f\,dA=-\int_M\langle\nabla h,\nabla f\rangle\,dA=\int_M f\,\Delta h\,dA$. Hence, if $-\Delta\phi=\lambda\phi$ and $-\Delta\psi=\mu\psi$, then $\lambda\int\phi\psi\,dA=\int(-\Delta\phi)\psi\,dA=\int\phi(-\Delta\psi)\,dA=\mu\int\phi\psi\,dA$, where the middle equality is this symmetry with $f=\phi$, $h=\psi$. If $\lambda\neq\mu$, this forces $\int_M\phi\psi\,dA=0$. Eigenfunctions with different eigenvalues are therefore orthogonal with respect to the inner product $\langle f,h\rangle:=\int_Mf\,h\,dA$ of functions, just as the eigenvectors of a symmetric matrix are.

Choosing them orthonormal, $\int_M\phi_j\phi_k\,dA=\delta_{jk}$ (equal to $1$ if $j=k$ and $0$ otherwise), any function $f$ on $M$ with finite $\int_Mf^2\,dA$ (a *square-integrable* function; every continuous function on a closed surface is one) can be expanded as

$$
f=\sum_k c_k\,\phi_k,\qquad c_k=\langle f,\phi_k\rangle=\int_M f\,\phi_k\,dA.\tag{20}
$$

The sum converges to $f$ in the mean-square sense: the squared error $\int_M\big(f-\sum_{k\le K}c_k\phi_k\big)^2dA$ of the partial sums tends to zero as $K\to\infty$.

**Eigenvalue as frequency.** The quantity behind the sign convention of [Section 3.5](#35-the-laplacebeltrami-operator) has a name, the *Dirichlet energy*: $E(f):=\int_M\lVert\nabla f\rVert^2dA=-\int_M f\,\Delta f\,dA\ge0$. It measures how much $f$ varies. The two notions describe the same expression from two sides: the Dirichlet energy is its value for a given $f$, and the negative semi-definiteness of $\Delta$ is the statement that this value is never negative. For a normalized eigenfunction, $E(\phi)=\lambda$, since $E(\phi)=-\int_M\phi\,\Delta\phi\,dA=\lambda\int_M\phi^2\,dA=\lambda$. Small eigenvalues therefore belong to slowly varying (low-frequency) eigenfunctions and large eigenvalues to rapidly oscillating (high-frequency) ones, exactly as on the circle ([Section 4.1](#41-eigenfunctions-and-spectrum)), where $\sin kx$ oscillates $k$ times around the circle and has eigenvalue $\lambda=k^2$. On a mesh, $E(f)=\mathbf{f}^\top\mathbf{W}\mathbf{f}$ (Section 6.3).

> **Use as a low-pass filter**
>
> Keeping only the first $K$ terms, $f_K=\sum_{k\lt K}c_k\phi_k$, gives a low-pass filter on the surface. Filtering the vertex positions $(x,y,z)$ smooths the mesh; filtering texture colors denoises them. The number $K$ controls the trade-off between compression and resolution.

**Invariance.** Since $\Delta_M$ is built from $\mathbf{G}$ alone, it does not depend on the coordinates used to label the points, which is the basis for defining textures without a UV map. It is also unchanged by an *isometry*, a deformation that preserves all lengths within the surface, such as bending a sheet of paper without stretching it; hence the spectrum and the eigenfunctions are unchanged as well. For example, a human body in different poses, which are approximately isometric, has approximately the same spectrum.

## 5. The heat kernel: a Gaussian on the surface

### 5.1 Why heat decays each eigen-component by $e^{-\lambda_kt}$

The heat equation $\partial_tu=\Delta u$ couples the values of $u$ at neighboring points, which makes it look difficult to solve. The eigenfunctions remove this coupling. Write the unknown solution as a combination of the eigenfunctions with time-dependent coefficients:

$$
u(x,t)=\sum_kc_k(t)\,\phi_k(x).\tag{21}
$$

Substituting this into $\partial_tu=\Delta u$ and using $\Delta\phi_k=-\lambda_k\phi_k$ gives

$$
\sum_k c_k'(t)\,\phi_k(x)=\sum_k c_k(t)\,\Delta\phi_k(x)=-\sum_k\lambda_k\,c_k(t)\,\phi_k(x).\tag{22}
$$

Since the $\phi_k$ are linearly independent, the coefficients of each $\phi_k$ must agree: $c_k'(t)=-\lambda_kc_k(t)$. This is an ordinary differential equation in a single variable, with the solution $c_k(t)=c_k(0)\,e^{-\lambda_kt}$. Setting $t=0$ in (21) gives $u_0=\sum_kc_k(0)\,\phi_k$, which is the expansion (20) of the initial state $u_0$; hence $c_k(0)=\langle u_0,\phi_k\rangle$. Therefore

$$
u(\cdot,t)=\sum_ke^{-\lambda_kt}\,\langle u_0,\phi_k\rangle\,\phi_k\;=:\;e^{t\Delta}u_0.\tag{23}
$$

The notation $e^{t\Delta}$ denotes the operator exponential, defined by this formula; in the discrete case it is the ordinary matrix exponential (Section 6.4). In words: **every frequency component decays independently, at a rate equal to its eigenvalue**. High frequencies (large $\lambda_k$) vanish quickly while low frequencies persist, so the signal becomes smoother with time. The $k=0$ component (the constant, with $\lambda_0=0$) never changes, so the average value is conserved.

[Figure 5](#figure-5) illustrates this on the circle, where the eigenfunctions are $\sin kx$ with $\lambda=k^2$. A square wave has the expansion $u_0=\frac4\pi\sum_{k\text{ odd}}\frac{\sin kx}{k}$, so the heat-flow solution is $u(x,t)=\frac4\pi\sum_{k\text{ odd}}e^{-k^2t}\frac{\sin kx}{k}$. The sharp corners of the square wave are carried by the high frequencies, which are damped first.

<figure class="post-illustration" id="figure-5">
  <img src="/static/img/blog/lbo-fig05.svg" alt="Left: a square wave on a circle smoothing out under heat flow. Right: damping factor exp(-lambda t) against frequency for the same times" loading="lazy">
  <figcaption>Figure 5. Heat diffusion on a circle. Left: a square wave smoothed by heat flow. Right: the damping factor $e^{-\lambda t}$ with $\lambda=k^2$ for the same times; a larger $t$ suppresses more frequencies.</figcaption>
</figure>

### 5.2 The heat kernel

If the initial temperature is a point heat source (a Dirac delta) at $y$, then $\langle\delta_y,\phi_k\rangle=\phi_k(y)$ and the solution is the **heat kernel**:

$$
h_t(x,y)=\sum_ke^{-\lambda_kt}\,\phi_k(x)\,\phi_k(y).\tag{24}
$$

Because the heat equation is linear, every initial condition is a superposition of point sources, so $u(x,t)=\int_Mh_t(x,y)\,u_0(y)\,dA(y)$: running the heat flow is the same as blurring $u_0$ with the kernel $h_t$. Two limits clarify the role of $t$. As $t\to0$, all factors $e^{-\lambda_kt}$ tend to 1 and $h_t$ concentrates into the delta at $y$. As $t\to\infty$, only the $k=0$ term survives; since $\phi_0=1/\sqrt{\mathrm{Area}(M)}$ is constant, $h_t\to1/\mathrm{Area}(M)$: heat is conserved and eventually spreads uniformly over a closed surface. For intermediate $t$ the kernel is a bump around $y$ that widens with $t$ ([Figure 6](#figure-6)); on a curved or bumpy surface, heat diffuses along the surface rather than through the surrounding space.

<figure class="post-illustration" id="figure-6">
  <img src="/static/img/blog/lbo-fig06.svg" alt="Normalized heat kernel spreading over a bumpy surface at increasing times" loading="lazy">
  <figcaption>Figure 6. Normalized heat kernel (center value set to 1) on a bumpy surface; heat spreads along the surface over time. The faint ring at small $t$ is ringing caused by truncating the expansion to 300 eigenfunctions, a real limitation of eigenbasis-based evaluation for small kernels.</figcaption>
</figure>

### 5.3 Relation to the Gaussian

In the plane the same construction gives the Gaussian of [Section 2](#2-the-heat-equation-diffusion-driven-by-the-laplacian). On a surface, for small $t$ the kernel still has a Gaussian shape, but in terms of the distance measured *along the surface*. This is made precise by Varadhan's formula:

$$
\lim_{t\to0}\,-4t\,\log h_t(x,y)=d_M(x,y)^2.\tag{25}
$$

To read this formula, note that taking the logarithm of the planar Gaussian and multiplying by $-4t$ leaves exactly $\lVert \mathbf{x}-\mathbf{y}\rVert^2$; Varadhan's formula <a id="ref-varadhan1967-53" href="#ref-varadhan1967">[Varadhan, 1967]</a> states the same on a surface, with the geodesic distance $d_M$ in place of $\lVert \mathbf{x}-\mathbf{y}\rVert$. Equivalently, $h_t(x,y)\approx C\,e^{-d_M(x,y)^2/4t}$ for small $t$, up to a slowly varying prefactor $C$. This justifies the term *geodesic Gaussian* ([Figure 7](#figure-7)).

<figure class="post-illustration" id="figure-7">
  <img src="/static/img/blog/lbo-fig07.svg" alt="Normalized heat kernel on the unit sphere against geodesic distance for t = 0.002, 0.01 and 0.05" loading="lazy">
  <figcaption>Figure 7. Normalized heat kernel on the unit sphere plotted against geodesic distance from the source: Gaussian-like in distance, wider for larger $t$.</figcaption>
</figure>

### 5.4 Heat kernel versus Gaussian kernel

The two coincide in the plane but not on a general surface. The heat kernel differs from a “Gaussian in geodesic distance” in the following ways.

- **Curvature.** The exact small-time expansion is $h_t(x,y)\approx(4\pi t)^{-1}e^{-d^2/4t}\,(u_0+t\,u_1+\cdots)$, and the correction terms depend on the curvature. For example, $h_t(x,x)\approx\frac{1}{4\pi t}\big(1+\tfrac{K(x)}{3}t\big)$, where $K$ is the Gaussian curvature: on a sphere ($K>0$) the heat stays slightly more concentrated than in the plane, and on a saddle ($K\lt 0$) it spreads slightly more.
- **Global effects.** On a closed surface the kernel tends to the constant $1/\mathrm{Area}$ as $t\to\infty$ ([Section 5.2](#52-the-heat-kernel)), whereas the planar Gaussian tends to zero, and if there are several shortest paths between two points (as on a torus), their contributions add.
- **Distance.** A Gaussian in the ambient Euclidean distance, as used in 3D Gaussian Splatting <a id="ref-kerbl2023-54" href="#ref-kerbl2023">[Kerbl et al., 2023]</a>, assigns weight to points that are close in space but far along the surface (across a thin fold or between two sheets). The heat kernel sees only the surface.
- **Positive definiteness.** The heat kernel $h_t(x,y)$ is a positive-definite kernel on every surface, whereas the Gaussian of the geodesic distance, $\exp(-d_M^2/2\sigma^2)$, is not positive definite for all bandwidths on a curved surface <a id="ref-feragen2015-54" href="#ref-feragen2015">[Feragen et al., 2015]</a>; hence they cannot be used interchangeably in kernel methods.
- **Numerics.** Truncating the eigen-expansion to $K$ terms produces ringing and small negative values (visible in [Figure 6](#figure-6)), which the exact kernel does not have.

In practice, the approximation “heat kernel $\approx$ geodesic Gaussian” is accurate when $t$ is small compared with the squared radius of curvature and the squared size of the surface features.

## References

* <a id="ref-foti2026"></a>Simone Foti, Caner Korkmaz, Stefanos Zafeiriou, and Tolga Birdal. Heat Kernel Textures: The Geodesic Gaussians That Do Not Splat. In *European Conference on Computer Vision (ECCV)*, 2026. arXiv:2609.07557. [<a href="#ref-foti2026-intro">Intro</a>]
* <a id="ref-kerbl2023"></a>Bernhard Kerbl, Georgios Kopanas, Thomas Leimkühler, and George Drettakis. 3D Gaussian Splatting for Real-Time Radiance Field Rendering. *ACM Transactions on Graphics (TOG)*, 42(4):1–14, 2023. [<a href="#ref-kerbl2023-2">2</a>, <a href="#ref-kerbl2023-54">5.4</a>]
* <a id="ref-varadhan1967"></a>S. R. S. Varadhan. On the Behavior of the Fundamental Solution of the Heat Equation with Variable Coefficients. *Communications on Pure and Applied Mathematics*, 20(2):431–455, 1967. [<a href="#ref-varadhan1967-53">5.3</a>]
* <a id="ref-feragen2015"></a>Aasa Feragen, François Lauze, and Søren Hauberg. Geodesic Exponential Kernels: When Curvature and Linearity Conflict. In *IEEE Conference on Computer Vision and Pattern Recognition (CVPR)*, 2015. [<a href="#ref-feragen2015-54">5.4</a>]

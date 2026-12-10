---
title: Forcing, Distillation, and DMD, Reading Causal Forcing++
category: paper-reviews
categoryLabel: Paper Reviews
date: 2026-12-10
readTime: 22 min read
summary: Teacher Forcing, Diffusion Forcing and Self Forcing decide what past frames a video model sees during training; DMD decides what loss lets it generate in a few steps. Causal Forcing++ fixes the step between them, the few-step initialization, by replacing causal ODE distillation with causal consistency distillation. A close reading of the paper, with figures.
visibility: public
---

Real-time world models, the kind that let a user steer a generated video while it plays, need two properties at once. The generator must be **causal**: frame $i$ may depend only on frames before it, so that the user's input at time $i$ can still change what comes next. And it must be **fast**: only one to four denoising steps per frame. The current recipe for getting both from a strong but slow bidirectional video diffusion model is *autoregressive (AR) diffusion distillation*, and the names that keep coming up around it, Teacher Forcing, Diffusion Forcing, Self Forcing, Causal Forcing, and Distribution Matching Distillation (DMD), are easy to mix up because they are not alternatives to one another. This article sorts them out and then reads one recent paper in detail: Causal Forcing++ <a id="ref-zhao2026-intro" href="#ref-zhao2026">[Zhao et al., 2026]</a>.

> **Summary**
>
> The "forcing" methods and DMD answer **different questions**. Teacher Forcing, Diffusion Forcing, and Self Forcing decide *which past frames the model conditions on during training*. DMD decides *which loss trains a few-step generator* without paired targets. Self Forcing depends on DMD: once the model conditions on its own generated frames, there is no ground-truth frame to regress to, so only a distribution-level loss works. Today's standard pipeline has three stages: (1) train an AR diffusion teacher, (2) initialize a few-step AR student, (3) refine it with asymmetric DMD on the student's own rollouts. Causal Forcing fixed stage 2 by distilling from an AR teacher instead of the bidirectional model. Causal Forcing++ keeps that target but replaces the expensive trajectory regression with **causal consistency distillation**, cutting the stage 2 cost by about 4× with no stored trajectories, and makes **frame-wise generation with 1–2 steps** work, halving first-frame latency.

## Table of contents
- [1. Two questions, two layers](#1-two-questions-two-layers)
- [2. What the model sees during training](#2-what-the-model-sees-during-training)
- [3. DMD: a loss that needs no paired target](#3-dmd-a-loss-that-needs-no-paired-target)
- [4. The three-stage pipeline](#4-the-three-stage-pipeline)
- [5. Why initialization matters](#5-why-initialization-matters)
  - [5.1 DMD refines but cannot bridge the architecture gap](#51-dmd-refines-but-cannot-bridge-the-architecture-gap)
  - [5.2 Frame-level injectivity](#52-frame-level-injectivity)
  - [5.3 Three candidate initializations, three failures](#53-three-candidate-initializations-three-failures)
- [6. Causal Forcing++: consistency distillation as the initializer](#6-causal-forcing-consistency-distillation-as-the-initializer)
  - [6.1 Same target as causal ODE distillation](#61-same-target-as-causal-ode-distillation)
  - [6.2 Why it is cheaper and better](#62-why-it-is-cheaper-and-better)
- [7. Why not causal DMD for the initialization](#7-why-not-causal-dmd-for-the-initialization)
- [8. Experiments](#8-experiments)
- [9. Extension to an action-conditioned world model](#9-extension-to-an-action-conditioned-world-model)
- [10. A critical reading](#10-a-critical-reading)
- [References](#references)

## 1. Two questions, two layers

An AR video diffusion model factorizes a video of $N$ frames as

$$
p_\theta(x^{1:N}_0)=\prod_{i=1}^{N}p_\theta\big(x^i_0\mid x^{<i}_0\big),
$$

and models each conditional with ordinary diffusion: frame $i$ starts from noise $x^i_1$ and is denoised to $x^i_0$ while attending, through a causal attention mask, to the frames before it. (Here $t=1$ is pure noise and $t=0$ is a clean frame, the flow-matching convention $x_t=(1-t)x_0+t\epsilon$ used by both papers.) At inference time the past frames are the model's *own* outputs, cached as keys and values, so generation can stream.

Turning a slow bidirectional model into such a fast causal one raises two separate questions:

1. **Context.** During training, what does frame $i$ condition on: real frames, noised real frames, or frames the model generated itself? Teacher Forcing, Diffusion Forcing, and Self Forcing are three answers.
2. **Few-step loss.** What objective makes the model produce a good frame in one to four steps instead of fifty? ODE distillation, consistency distillation, and score distillation such as DMD are the answers.

A method is a choice on both axes. The rest of the article keeps them apart.

## 2. What the model sees during training

[Figure 1](#figure-1) shows the three context strategies next to inference.

<figure class="post-illustration" id="figure-1">
  <img src="/static/img/blog/cfpp-fig01.svg" alt="Four rows of frame boxes: Teacher Forcing conditions frame i on real frames, Diffusion Forcing on noised real frames, Self Forcing on frames the model generated, matching inference" loading="lazy">
  <figcaption>Figure 1. What frame $i$ conditions on during training. Only Self Forcing matches the inference-time context, and it is the only one whose training signal is not a per-frame regression.</figcaption>
</figure>

**Teacher Forcing.** Frame $i$ is denoised while attending to the *clean ground-truth* frames $x^{<i}_0$, which is what the conditional $p(x^i_0\mid x^{<i}_0)$ literally asks for. The loss is the usual per-frame denoising loss. The weakness is *exposure bias*: at inference the history consists of generated frames, which carry small errors that the model has never seen during training, and the errors compound over the rollout.

**Diffusion Forcing** <a id="ref-chen2024-2" href="#ref-chen2024">[Chen et al., 2024]</a>. Each frame receives its own, independent noise level, and frame $i$ attends to the *noised* history $x^{<i}_t$. This makes variable-length generation and flexible sampling schedules natural, and the noise is often described as a cushion against exposure bias. Causal Forcing <a id="ref-zhu2026-2" href="#ref-zhu2026">[Zhu et al., 2026]</a> argues the opposite for AR video distillation: the model is trained on noisy histories but conditioned on clean ones at inference, which is itself a train–test mismatch. Their Proposition 3.4 states that the AR diffusion-forcing model does not match the data conditional, and experimentally a teacher-forcing AR teacher beats a diffusion-forcing one. Both Causal Forcing and Causal Forcing++ therefore train their AR teacher with **teacher forcing**.

**Self Forcing** <a id="ref-huang2025-2" href="#ref-huang2025">[Huang et al., 2025]</a>. During training, the model generates the whole video autoregressively, with the same KV cache and the same few steps as at inference, and the loss is applied to the generated video. Training and inference now see the same kind of history. The price is that the generated frames have no ground-truth counterpart, so there is nothing to regress frame $i$ to. The loss must judge the rollout as a whole, at the level of distributions: DMD, SiD, or a GAN loss. Self Forcing is therefore not a loss itself; it is a context strategy that *requires* a distribution-matching loss.

| | context for frame $i$ in training | training signal | remaining problem |
|---|---|---|---|
| Teacher Forcing | clean real frames | per-frame denoising | exposure bias at inference |
| Diffusion Forcing | independently noised real frames | per-frame denoising | noisy-vs-clean history mismatch |
| Self Forcing | the model's own frames (KV cache) | distribution matching (DMD, SiD, GAN) | needs a good few-step initialization |

## 3. DMD: a loss that needs no paired target

Distribution Matching Distillation <a id="ref-yin2024-3" href="#ref-yin2024">[Yin et al., 2024]</a> trains a few-step generator $G_\theta$ so that the distribution of its samples matches the distribution of a pretrained diffusion teacher. It minimizes the KL divergence from the generator distribution $p_\theta$ to the data distribution, measured after both are diffused to noise level $t$, and the gradient takes a simple form:

$$
\nabla_\theta \mathbb{E}_t\Big[D_{\mathrm{KL}}\big(p_{\theta,t} \| p_{\mathrm{data},t}\big)\Big]=- \mathbb{E}_{\tilde x,t,\tilde x_t}\Big[\big(s_{\mathrm{real}}(\tilde x_t,t)-s_{\mathrm{fake}}(\tilde x_t,t)\big)\frac{\partial\tilde x}{\partial\theta}\Big].
$$

Here $\tilde x=G_\theta(z)$ is a generated sample and $\tilde x_t$ its noised version. The two scores are estimated by two diffusion models ([Figure 2](#figure-2)): $s_{\mathrm{real}}$ is the frozen teacher, which knows where real data lies, and $s_{\mathrm{fake}}$ is a second diffusion model trained online on the generator's own samples, which knows where the generator currently puts its mass. Their difference points from the generator's distribution toward the data distribution, and it is backpropagated through the sample into the generator.

<figure class="post-illustration" id="figure-2">
  <img src="/static/img/blog/cfpp-fig02.svg" alt="DMD block diagram: generator output is noised, scored by a frozen real-score model and an online fake-score model, and their difference is backpropagated to the generator" loading="lazy">
  <figcaption>Figure 2. The DMD update. The generator never sees a target frame; it only receives the difference between the teacher's score and the score of its own current distribution.</figcaption>
</figure>

Three properties of DMD drive everything that follows.

- **No paired targets.** The loss asks only whether a sample is plausible under the teacher. This is exactly what Self Forcing needs, since its generated histories have no ground truth.
- **The teacher can have a different architecture.** In *asymmetric* DMD, introduced by CausVid <a id="ref-yin2025-3" href="#ref-yin2025">[Yin et al., 2025]</a>, the real score comes from the strong bidirectional model while the student is causal. CausVid trained the student under diffusion forcing on real data; Self Forcing replaced that with student self-rollout, and that combination is the stage 3 of all the methods below. In Causal Forcing++ the real score is even computed by a larger model, Wan2.1-14B, while the student is 1.3B.
- **Reverse KL is mode-seeking.** Minimizing $D_{\mathrm{KL}}(p_\theta\|p_{\mathrm{data}})$ heavily penalizes samples where the data has little mass and barely penalizes missing modes. The generator concentrates on high-density regions: sharp samples, less diversity, and, in video, a tendency toward weaker motion. It is also hard to train from scratch, which is why every pipeline starts DMD from an already reasonable few-step student. [Section 7](#7-why-not-causal-dmd-for-the-initialization) shows that mode-seeking has a further cost in the AR setting.

## 4. The three-stage pipeline

Causal Forcing++ adopts the terminology of Causal Forcing, in which AR diffusion distillation has three stages ([Figure 3](#figure-3)):

1. **Stage 1, AR teacher:** train a multi-step AR diffusion model with teacher forcing.
2. **Stage 2, few-step initialization:** distill a few-step AR student.
3. **Stage 3, asymmetric DMD:** refine the student with DMD on its own rollouts, with a bidirectional teacher providing the real score.

<figure class="post-illustration" id="figure-3">
  <img src="/static/img/blog/cfpp-fig03.svg" alt="Grid of three methods by three stages: Self Forcing has no AR teacher and distills from the bidirectional model; Causal Forcing adds a teacher-forcing AR teacher and causal ODE distillation; Causal Forcing++ replaces stage 2 with causal consistency distillation" loading="lazy">
  <figcaption>Figure 3. Where each method changes the pipeline (blue: new in that method, red: the step later shown to be flawed). Stage 3 is the same asymmetric DMD with self-rollout throughout. Stage 2 costs are those reported in the Causal Forcing++ ablation at the 80K-video scale.</figcaption>
</figure>

Read in order, the line of work moves backward through the pipeline. CausVid introduced asymmetric DMD. Self Forcing fixed the *context* in stage 3 by switching to self-rollout. Causal Forcing fixed the *teacher* in stage 2. Causal Forcing++ fixes the *cost and the objective* of stage 2.

## 5. Why initialization matters

### 5.1 DMD refines but cannot bridge the architecture gap

Distilling a bidirectional model into a causal few-step student closes two gaps at once: the *step gap* (many steps to few) and the *architecture gap* (full attention to causal attention). Causal Forcing isolates the second with a controlled experiment. They initialize the AR student from a bidirectional model that has already been distilled to few steps with standard DMD, so that only the architecture gap remains, and then run asymmetric DMD. The result is still clearly worse than the bidirectional DMD student. The conclusion is that **DMD acts as a refiner rather than a complete trainer**: whatever the initialization gets wrong about causality, stage 3 cannot repair. The architecture gap must be closed in stage 2.

### 5.2 Frame-level injectivity

Stage 2 in CausVid and Self Forcing is *ODE distillation*: sample the bidirectional teacher's probability-flow ODE (PF-ODE) trajectories offline, and train the causal student to regress from an intermediate noisy frame to the trajectory's clean endpoint,

$$
\theta^*=\arg\min_\theta\ \mathbb{E}\Big[\big\lVert G_\theta\big(x^i_t,x^{<i}_t,t\big)-x^i_0\big\rVert^2\Big].
$$

Regression with an MSE loss recovers a deterministic map only if the training pairs come from one: each input must have a single target. For a bidirectional student this holds at the level of whole videos, because the PF-ODE is a bijection. For a *causal* student it must hold **per frame**: every noisy frame, together with its history, must determine one clean frame. Causal Forcing calls this **frame-level injectivity**. A bidirectional teacher violates it, because it denoises frame $i$ using the *future* frames as well. The same noisy frame $x^i_t$, followed by different futures, ends at different clean frames. The causal student cannot see the future, so the best it can do under MSE is the average of all those endpoints ([Figure 4](#figure-4)):

$$
G^*_\theta\big(x^i_t,x^{<i}_t,t\big)=\mathbb{E}\big[x^i_0\mid x^i_t,x^{<i}_t,t\big].
$$

A conditional mean over different clean frames is a blurred frame, and it is not a sample from the data distribution. Causal Forcing proves that such collisions occur with non-zero probability (their Lemma 3.2 and Proposition 3.3).

<figure class="post-illustration" id="figure-4">
  <img src="/static/img/blog/cfpp-fig04.svg" alt="Left: one noisy frame with two possible futures leads to two clean frames A and B, and regression learns their mean. Right: with an AR teacher and the real history, the noisy frame leads to a single clean frame" loading="lazy">
  <figcaption>Figure 4. Frame-level injectivity. With a bidirectional teacher (left), the clean endpoint of frame $i$ depends on frames the causal student never sees, so regression learns their mean. An AR teacher (right) conditions on the same information as the student, so the flow map is well defined.</figcaption>
</figure>

The fix in Causal Forcing is to make the teacher of stage 2 an **AR** model, the teacher-forcing model from stage 1. Its PF-ODE for frame $i$ depends only on $x^i_t$ and the real history $x^{<i}_{\mathrm{gt}}$, exactly the student's inputs, so the regression target is the teacher's *AR-conditional flow map* rather than a blur. This is *causal ODE distillation*.

### 5.3 Three candidate initializations, three failures

Causal Forcing worked in the regime of prior work: chunk-wise generation (three latent frames per AR step) with four sampling steps. Causal Forcing++ targets a harsher one: **frame-wise** generation with only **one or two** steps, which is what actually reduces response latency. In that regime the paper examines the three initializations in use and finds that each fails for a different reason:

- **ODE distillation from the bidirectional model** (CausVid, Self Forcing) is *misaligned*, for the reason above. After DMD it already degrades in the chunk-wise 4-step setting and breaks down completely at frame-wise 1 step: VBench Total below 80 and a Dynamic Degree of 0 to 2 in every frame-wise setting.
- **The multi-step AR diffusion model itself** (used directly by LiveAvatar and WorldPlay) is aligned but *lacks few-step ability*. Smaller AR units mean more AR calls per video, and fewer steps mean more error per call; the two compound during self-rollout. At 1 step it nearly collapses after DMD: Dynamic Degree 0, VisionReward 1.10.
- **Causal ODE distillation** (Causal Forcing) is aligned and few-step, but *too costly to scale*. Every training video needs a full 48-step PF-ODE trajectory from the AR teacher, generated and stored offline, and regenerated whenever the teacher, the data, or the chunk size changes. At 80K videos, data curation plus training costs about 11,600 A800 GPU hours and 1,900 GiB of storage.

The requirement is therefore an initialization that is **AR, few-step, and scalable** at the same time.

## 6. Causal Forcing++: consistency distillation as the initializer

### 6.1 Same target as causal ODE distillation

The key observation of the paper is that causal ODE distillation is learning a familiar object. Its minimizer is the AR teacher's flow map

$$
f_\phi:\ \big(x^i_t,x^{<i}_{\mathrm{gt}},t\big)\mapsto x^i_0,
$$

which sends any noisy frame along the teacher's PF-ODE to its clean endpoint. That is exactly the *consistency function* of consistency models <a id="ref-song2023-61" href="#ref-song2023">[Song et al., 2023]</a>, made conditional on the AR history. Consistency models learn this function without ever integrating a full trajectory: they only require that the predictions from two adjacent points on the same trajectory agree. Lifted to the AR setting with teacher forcing, this gives the **causal consistency distillation (causal CD)** objective

$$
\theta^*=\arg\min_\theta\ \mathbb{E}_{x_{\mathrm{gt}},\epsilon,t,i}\Big[w(t) d\Big(G_\theta\big(x^i_t,x^{<i}_{\mathrm{gt}},t\big),\ G_{\theta^-}\big(\hat x^i_{t-\Delta t},x^{<i}_{\mathrm{gt}},t-\Delta t\big)\Big)\Big],
$$

where

- $x^i_t$ is a **real** frame $x^i_{\mathrm{gt}}$ noised by the forward process;
- $\hat x^i_{t-\Delta t}$ is obtained from $x^i_t$ by **one** ODE step of the AR teacher, conditioned on the real history $x^{<i}_{\mathrm{gt}}$;
- $\theta^-$ is an exponential moving average of $\theta$ with stopped gradients, $w(t)$ a timestep weight, and $d$ a distance (the squared norm in the paper);
- the student is parameterized through a velocity network as $G_\theta(x^i_t,x^{<i}_{\mathrm{gt}},t)=x^i_t-t v_\theta(x^i_t,x^{<i}_{\mathrm{gt}},t)$.

By the standard consistency-distillation analysis, the optimum differs from the teacher's flow map only by the ODE solver's discretization error, $O\big((\Delta t)^p\big)$ for a $p$-th order solver. Causal ODE distillation and causal CD therefore **aim at the same function**. They differ in how the supervision is obtained ([Figure 5](#figure-5)): ODE distillation jumps from $t$ to $0$ along pre-generated trajectories, while CD enforces agreement locally, between adjacent timesteps, on real data. The paper uses 48 discretized timesteps and the Euler solver.

<figure class="post-illustration" id="figure-5">
  <img src="/static/img/blog/cfpp-fig05.svg" alt="Top: causal ODE distillation regresses a point on a stored 48-step teacher trajectory directly to its clean endpoint. Bottom: causal CD noises a real frame, takes one teacher ODE step, and asks the student's predictions from both points to agree" loading="lazy">
  <figcaption>Figure 5. Causal ODE distillation versus causal consistency distillation. Both condition on the real history $x^{<i}_{\mathrm{gt}}$ and both learn the AR teacher's flow map; CD needs one online teacher step per iteration instead of a stored trajectory per sample.</figcaption>
</figure>

The idea is not entirely new to this paper. Causal Forcing already introduced causal CD (its Section 3.4) as a few-step model in its own right, showed that it beats an asymmetric CD with a bidirectional teacher, and remarked that it "may also serve as a substitute for causal ODE distillation", leaving this to future work. Causal Forcing++ is that future work, carried out in the harder frame-wise regime.

### 6.2 Why it is cheaper and better

**Efficiency.** One teacher ODE step per training iteration, computed online on real videos, replaces a full 48-step trajectory per training video computed and stored offline. At the 80K-video scale this cuts the stage 2 cost from about 11,600 to about 2,900 A800 GPU hours (4×) and the auxiliary storage from about 1,900 GiB to zero. Nothing has to be regenerated when the teacher or the data changes.

**Quality.** ODE distillation asks the student to bridge the whole interval from $t$ to $0$ in one regression. CD only pairs $x^i_t$ with $\hat x^i_{t-\Delta t}$, a gap of $\Delta t$, which is an easier target to fit. In the experiments, causal CD matches or beats causal ODE distillation both when evaluated directly at the end of stage 2 and after DMD.

The resulting pipeline keeps stage 1 and stage 3 of Causal Forcing and replaces only stage 2. Relative to Self Forcing it is correct (it targets the true AR flow map) and cheaper. Relative to Causal Forcing it reaches the same target more cheaply and, empirically, more accurately.

## 7. Why not causal DMD for the initialization

If consistency distillation works as an initializer, what about score distillation? In bidirectional distillation DMD usually beats CD on quality, so a *causal DMD*, with an AR real score, an AR fake score, and an AR student trained under teacher forcing, looks like a natural candidate:

$$
\nabla_\theta \mathbb{E}_t\Big[D_{\mathrm{KL}}\big(p_{\theta,t}(\tilde x^i_t\mid x^{<i}_{\mathrm{gt}}) \| p_{\mathrm{data},t}(\tilde x^i_t\mid x^{<i}_{\mathrm{gt}})\big)\Big]=- \mathbb{E}\Big[\big(s_{\mathrm{real}}(\tilde x^i_t,x^{<i}_{\mathrm{gt}},t)-s_{\mathrm{fake}}(\tilde x^i_t,x^{<i}_{\mathrm{gt}},t)\big)\frac{\partial\tilde x^i}{\partial\theta}\Big].
$$

Note that this is a *purely causal* DMD used for stage 2, distinct from the asymmetric DMD of stage 3.

The paper finds the reverse of the bidirectional ordering. Causal DMD is worse than causal CD both at the end of stage 2 and after stage 3, and the way it fails is instructive: its **first few frames are sharper** than those of causal CD, but later frames drift quickly, with camera shifts and eventually unacceptable quality. The explanation offered is the KL direction ([Figure 6](#figure-6)). CD behaves like forward KL and covers the modes; DMD minimizes reverse KL and concentrates its mass on a sharp mode. Under a clean history, concentration helps, which is why the first frames look better. But during rollout the history drifts away from the real one, and the conditional distribution shifts with it. A broad distribution keeps part of its mass in the good-quality region after the shift; a sharp one moves almost entirely into the poor region, and the next frame is conditioned on that. Mode-seeking makes the model **more sensitive to exposure bias**.

<figure class="post-illustration" id="figure-6">
  <img src="/static/img/blog/cfpp-fig06.svg" alt="Two panels: a broad blue distribution shifted by history drift keeps some mass in the good region; a narrow red distribution shifted by the same amount moves entirely into the poor region" loading="lazy">
  <figcaption>Figure 6. A schematic of why mode-seeking amplifies exposure bias, redrawn after the paper's intuition. The same drift of the history moves a broad (mode-covering) conditional only partly into the poor-quality region, but a sharp (mode-seeking) one almost entirely.</figcaption>
</figure>

This also clarifies the division of labor in the pipeline. Mode-seeking DMD is fine as the *last* stage, where the student already rolls out on its own history and the loss sees the whole generated video. As the *initializer*, trained under teacher forcing on clean histories, it produces a student that is brittle exactly where self-rollout will test it.

## 8. Experiments

**Setup.** All models derive from Wan2.1-1.3B <a id="ref-wan2025-8" href="#ref-wan2025">[Wan Team, 2025]</a> and generate 81 frames at 480×832, frame-wise. Stages 1 and 2 use 80K videos from OpenVid; stage 3 uses VidProM prompts. The three stages train for 20K, 5K, and 1K steps with batch size 64. The real score in stage 3 comes from Wan2.1-14B. For the 1- and 2-step students, the first latent frame is still generated with 4 steps (a trick from ASD <a id="ref-yang2025-8" href="#ref-yang2025">[Yang et al., 2025]</a>), and the remaining 20 latent frames with 1 or 2 steps. Quality is measured with VBench <a id="ref-huang2024-8" href="#ref-huang2024">[Huang et al., 2024]</a> and VisionReward <a id="ref-xu2024-8" href="#ref-xu2024">[Xu et al., 2024]</a>; throughput and first-frame latency are measured on one A800, excluding the VAE.

**Main comparison** (Table 1 of the paper; the three baselines are chunk-wise with 4 steps):

| model | throughput (FPS) | latency (s) | VBench Total | Quality | Semantic | Dynamic | VisionReward | Instruct. |
|---|---|---|---|---|---|---|---|---|
| CausVid | 10.4 | 0.60 | 81.33 | 83.98 | 70.72 | 62 | 5.741 | 12 |
| Self Forcing | 10.4 | 0.60 | 83.74 | 84.48 | 80.77 | 57 | 5.820 | 48 |
| Causal Forcing | 10.4 | 0.60 | 84.04 | 84.59 | **81.84** | 68 | 6.326 | **56** |
| CF++ (1 step) | **20.7** | **0.27** | 83.35 | 84.50 | 78.75 | 66 | 5.412 | 38 |
| CF++ (2 steps) | 14.1 | **0.27** | **84.14** | 84.89 | 81.13 | 64 | 6.661 | 51 |
| CF++ (4 steps) | 8.69 | **0.27** | 84.10 | **84.94** | 80.75 | **71** | **6.798** | 47 |

With 2 steps, frame-wise Causal Forcing++ slightly exceeds chunk-wise 4-step Causal Forcing in VBench Total (+0.10), Quality (+0.30), and VisionReward (+0.335), at 1.4× the throughput and half the first-frame latency. It is somewhat behind in Semantic score, Dynamic Degree, and Instruction Following.

**Ablation over initializations** ([Figure 7](#figure-7), from Table 2 of the paper). Stage 2 is identical across the three settings; only the number of steps in stage 3 changes.

<figure class="post-illustration" id="figure-7">
  <img src="/static/img/blog/cfpp-fig07.svg" alt="Line chart of VisionReward against 1, 2 and 4 sampling steps for five stage 2 initializations; causal CD is highest at 2 and 4 steps, causal ODE is close, causal DMD slightly lower, and the multi-step AR model and bidirectional ODE initialization are far lower" loading="lazy">
  <figcaption>Figure 7. VisionReward after stage 3 for each stage 2 initialization, frame-wise generation. Values from Table 2 of Causal Forcing++.</figcaption>
</figure>

The ablation supports the three claims of the paper.

- **A few-step initialization is indispensable.** The multi-step AR model as initializer is far behind at every step count, and at 1 step it has a Dynamic Degree of 0 and an Instruction Following score of −14.
- **Causal CD is at least as good as causal ODE, at a quarter of the cost.** VBench Total: 83.35 vs. 83.06 (1 step), 84.14 vs. 83.77 (2 steps), 84.10 vs. 83.78 (4 steps). At 1 step causal ODE is marginally ahead on VisionReward (5.464 vs. 5.412) and Instruction Following (40 vs. 38); at 4 steps it has the higher Dynamic Degree (75 vs. 71).
- **Causal DMD is the weaker initializer.** Its VisionReward is about 0.5 below causal CD in every setting, and its VBench Total is below causal CD and usually below causal ODE.

## 9. Extension to an action-conditioned world model

The paper also distills a camera-controlled generator in the spirit of Genie 3 <a id="ref-ball2025-9" href="#ref-ball2025">[Ball et al., 2025]</a>. Camera poses are the action signal. The training set is annotated with camera poses using WorldPlay <a id="ref-sun2025-9" href="#ref-sun2025">[Sun et al., 2025]</a>; Wan2.1-1.3B is fine-tuned into a bidirectional pose-conditioned model, with poses injected through PRoPE <a id="ref-li2025-9" href="#ref-li2025">[Li et al., 2025]</a>; and Causal Forcing++ distills it into an interactive AR model. The results are qualitative only (moving forward, then tilting the camera down), and the action-conditioned model is chunk-wise with 4 steps. Bringing it to the frame-wise 2-step setting is left for future work.

## 10. A critical reading

**Where the latency gain comes from.** First-frame latency drops from 0.60 s to 0.27 s, but it is identical for the 1-, 2-, and 4-step students, because the first latent frame is always generated with 4 steps. The halving therefore comes from the **smaller AR unit**, one latent frame instead of a three-frame chunk, not from fewer steps. The step count shows up in throughput instead: 20.7, 14.1, and 8.69 FPS for 1, 2, and 4 steps, so the frame-wise 4-step student is actually *slower* than the chunk-wise baselines (10.4 FPS). The contribution of Causal Forcing++ is that frame-wise generation stays good enough to be worth this trade, which the earlier initializations could not achieve.

**The quality gains are small; the cost gain is large.** Against Causal Forcing, the headline improvements are 0.1 in VBench Total and 0.3 in Quality, while Semantic, Dynamic Degree, and Instruction Following are lower in the 2-step setting. The clearer result is the stage 2 cost: 4× fewer GPU hours, no storage, and nothing to regenerate. That is what makes the frame-wise, low-step regime affordable to explore at all.

**Positioning.** The paper itself places causal CD close to APT2 <a id="ref-lin2025-10" href="#ref-lin2025">[Lin et al., 2025]</a>, which also initializes its (GAN-based) AR generator with teacher-forcing consistency distillation. The distinction drawn is motivation and framework: Causal Forcing++ derives causal CD as an equivalent substitute for causal ODE distillation and stays within asymmetric DMD with a KV cache, whereas APT2 uses CD heuristically in a GAN pipeline without a temporal KV cache. APT2 is not open-source and is not compared.

**What remains open.** All experiments generate 81 frames, about five seconds. The stage 3 teacher, like every DMD teacher so far, only judges clips of that length, so drift over minutes is not supervised; that is the problem Self-Forcing++ <a id="ref-cui2025-10" href="#ref-cui2025">[Cui et al., 2025]</a> addresses. The mode-seeking analysis of Section 3.4 of the paper is an intuition, illustrated with a schematic, rather than a measurement. And the paper is a technical report, with all efficiency numbers on A800 rather than the H100 used in the Self Forcing and Causal Forcing papers, so the latencies are not directly comparable across papers.

**The general lesson** is about where to spend effort in a distillation pipeline. DMD is good at the last mile and bad at fixing a wrong starting point, and its mode-seeking nature makes it fragile under the very exposure bias that self-rollout is meant to address. A reliable pipeline therefore needs a *correct* initializer (the AR teacher's flow map, not a blur) and a *cheap* one, so that harder regimes can be explored. Causal Forcing supplied the first; Causal Forcing++ supplies the second.

## References

* <a id="ref-zhao2026"></a>Min Zhao, Hongzhou Zhu, Kaiwen Zheng, Zihan Zhou, Bokai Yan, Xinyuan Li, Xiao Yang, Chongxuan Li, and Jun Zhu. Causal Forcing++: Scalable Few-Step Autoregressive Diffusion Distillation for Real-Time Interactive Video Generation. Technical report, arXiv:2605.15141, 2026. [<a href="#ref-zhao2026-intro">Intro</a>]
* <a id="ref-chen2024"></a>Boyuan Chen, Diego Martí Monsó, Yilun Du, Max Simchowitz, Russ Tedrake, and Vincent Sitzmann. Diffusion Forcing: Next-token Prediction Meets Full-Sequence Diffusion. In *Advances in Neural Information Processing Systems (NeurIPS)*, 2024. [<a href="#ref-chen2024-2">2</a>]
* <a id="ref-zhu2026"></a>Hongzhou Zhu, Min Zhao, Guande He, Hang Su, Chongxuan Li, and Jun Zhu. Causal Forcing: Autoregressive Diffusion Distillation Done Right for High-Quality Real-Time Interactive Video Generation. In *International Conference on Machine Learning (ICML)*, 2026. arXiv:2602.02214. [<a href="#ref-zhu2026-2">2</a>]
* <a id="ref-huang2025"></a>Xun Huang, Zhengqi Li, Guande He, Mingyuan Zhou, and Eli Shechtman. Self Forcing: Bridging the Train-Test Gap in Autoregressive Video Diffusion. arXiv:2506.08009, 2025. [<a href="#ref-huang2025-2">2</a>]
* <a id="ref-yin2024"></a>Tianwei Yin, Michaël Gharbi, Richard Zhang, Eli Shechtman, Frédo Durand, William T. Freeman, and Taesung Park. One-step Diffusion with Distribution Matching Distillation. In *IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR)*, 2024. [<a href="#ref-yin2024-3">3</a>]
* <a id="ref-yin2025"></a>Tianwei Yin, Qiang Zhang, Richard Zhang, William T. Freeman, Frédo Durand, Eli Shechtman, and Xun Huang. From Slow Bidirectional to Fast Autoregressive Video Diffusion Models. In *IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR)*, 2025. [<a href="#ref-yin2025-3">3</a>]
* <a id="ref-song2023"></a>Yang Song, Prafulla Dhariwal, Mark Chen, and Ilya Sutskever. Consistency Models. In *International Conference on Machine Learning (ICML)*, 2023. [<a href="#ref-song2023-61">6.1</a>]
* <a id="ref-wan2025"></a>Wan Team. Wan: Open and Advanced Large-Scale Video Generative Models. arXiv:2503.20314, 2025. [<a href="#ref-wan2025-8">8</a>]
* <a id="ref-yang2025"></a>Yongqi Yang, Huayang Huang, Xu Peng, Xiaobin Hu, Donghao Luo, Jiangning Zhang, Chengjie Wang, and Yu Wu. Towards One-step Causal Video Generation via Adversarial Self-Distillation. arXiv:2511.01419, 2025. [<a href="#ref-yang2025-8">8</a>]
* <a id="ref-huang2024"></a>Ziqi Huang, Yinan He, Jiashuo Yu, Fan Zhang, Chenyang Si, Yuming Jiang, Yuanhan Zhang, Tianxing Wu, Qingyang Jin, Nattapol Chanpaisit, *et al.* VBench: Comprehensive Benchmark Suite for Video Generative Models. In *IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR)*, 2024. [<a href="#ref-huang2024-8">8</a>]
* <a id="ref-xu2024"></a>Jiazheng Xu, Yu Huang, Jiale Cheng, Yuanming Yang, Jiajun Xu, Yuan Wang, Wenbo Duan, Shen Yang, Qunlin Jin, Shurun Li, *et al.* VisionReward: Fine-Grained Multi-Dimensional Human Preference Learning for Image and Video Generation. arXiv:2412.21059, 2024. [<a href="#ref-xu2024-8">8</a>]
* <a id="ref-ball2025"></a>Philip J. Ball, Jakob Bauer, Frank Belletti, *et al.* Genie 3: A New Frontier for World Models. 2025. [<a href="#ref-ball2025-9">9</a>]
* <a id="ref-sun2025"></a>Wenqiang Sun, Haiyu Zhang, Haoyuan Wang, Junta Wu, Zehan Wang, Zhenwei Wang, Yunhong Wang, Jun Zhang, Tengfei Wang, and Chunchao Guo. WorldPlay: Towards Long-Term Geometric Consistency for Real-Time Interactive World Modeling. arXiv:2512.14614, 2025. [<a href="#ref-sun2025-9">9</a>]
* <a id="ref-li2025"></a>Ruilong Li, Brent Yi, Junchen Liu, Hang Gao, Yi Ma, and Angjoo Kanazawa. Cameras as Relative Positional Encoding. In *Advances in Neural Information Processing Systems (NeurIPS)*, 2025. [<a href="#ref-li2025-9">9</a>]
* <a id="ref-lin2025"></a>Shanchuan Lin, Ceyuan Yang, Hao He, Jianwen Jiang, Yuxi Ren, Xin Xia, Yang Zhao, Xuefeng Xiao, and Lu Jiang. Autoregressive Adversarial Post-Training for Real-Time Interactive Video Generation. In *Advances in Neural Information Processing Systems (NeurIPS)*, 2025. [<a href="#ref-lin2025-10">10</a>]
* <a id="ref-cui2025"></a>Justin Cui, Jie Wu, Ming Li, Tao Yang, Xiaojie Li, Rui Wang, Andrew Bai, Yuanhao Ban, and Cho-Jui Hsieh. Self-Forcing++: Towards Minute-Scale High-Quality Video Generation. arXiv:2510.02283, 2025. [<a href="#ref-cui2025-10">10</a>]

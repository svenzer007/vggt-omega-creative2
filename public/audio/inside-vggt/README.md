# Narration for "Play the data flow" (Inside VGGT-Ω page)

Drop recorded clips here, one per step:

```
step-01.mp3  step-02.mp3  …  step-11.mp3
```

When the play button reaches a step, the site plays that step's clip. If a clip is missing,
the browser's built-in voice reads the script below instead, so you can record a few steps
at a time and the rest still have sound.

Tips: record each step as its own file, MP3 at 128 kbps or higher, about 10–15 seconds each.
Trim the silence at the start and end. The next step starts when the clip ends.

## Script

The same text lives in `src/features/inside-vggt/content.tsx` (`FLOW_STEPS[].narration`).
If you change the wording you say out loud, update it there too so the fallback voice matches.

1. A robot's camera captures a set of images. VGGT-Omega takes any number of them at once, from static or dynamic scenes. The first frame is the reference: every pose and depth the model predicts is expressed in that first camera's coordinate frame.
2. Each image is cut into sixteen by sixteen pixel patches, and each patch becomes a token. The encoder starts from DINOv3, a self-supervised vision model, so it already understands visual features before it learns anything about 3D.
3. Every frame contributes its image tokens, plus one camera token and sixteen register tokens. The camera token will become this frame's pose and field of view. The registers are a compact summary of the scene that the frames use to share information.
4. Inside the backbone, frame attention lets the tokens of one image talk only to each other. This is single-image reasoning: surfaces, edges and depth cues within one view.
5. Next comes a cross-frame layer. In most of these layers, global attention connects every token in every frame. In one quarter of them, only the registers talk across frames. That bottleneck saves about twenty-three percent of the backbone's training compute, with almost no loss in accuracy.
6. These two kinds of layers alternate through the whole backbone. Along the way, attention learns which patches in different images see the same 3D point. In classical Structure from Motion, that is the job of feature matching and epipolar geometry.
7. Two heads decode the result in a single pass. The camera head reads the camera tokens and the registers. The dense head turns the image tokens into a dense map, using a light MLP and pixel shuffle instead of heavy convolutions.
8. For each frame, the model outputs nine camera numbers: a rotation quaternion, a translation, and two field-of-view angles. It also outputs a depth value and a confidence for every pixel.
9. 3D points are not predicted directly. Each pixel is lifted into 3D using its depth and the camera intrinsics, then moved into the reference frame with the camera pose. This is the camera projection model, run in reverse.
10. The registers are useful on their own. Fed into a vision-language-action robot policy, they raised the success rate on the LIBERO manipulation benchmark from ninety-seven point one to ninety-eight point five percent.
11. Finally, the geometry reaches the robot. Camera poses give localization, point maps build the map, and depth with confidence shows free space for planning and manipulation. For the highest precision, these outputs can also initialise bundle adjustment.

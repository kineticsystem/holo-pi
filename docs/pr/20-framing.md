# Frame a Medium: Zoom, Pan and Depth, with the Mouse

Pull request [#20](https://github.com/kineticsystem/holo-pi/pull/20), branch `framing`.

## Goal

We want to choose which part of a quilt or of a quilt video the Looking Glass shows, and where its scene lies in depth. We want to do it with the mouse, on the picture, while the Looking Glass follows.

## Decisions

**A tab next to Library and Play.** **Frame**, `#/frame`, is about the medium the Looking Glass shows. Without one, it says what to show.

**The middle view, not the hologram.** A browser cannot show the hologram. The middle view is what we see from the front, and it is the one view the depth does not move.

**The view has the quilt's grade.** We frame what we see on the Looking Glass. The GPU grades the single view, as a quilt of one view.

**The page moves the view itself.** A step of the mouse changes where the picture sits in its frame, in the browser, and sends the framing. The server gives the view once.

**The wheel zooms around the pointer.** What is under the pointer stays under it. A drag moves the picture, the wheel with Shift changes the depth, a double click shows the whole picture again. The keys do the same, and four sliders show the values.

**Four numbers beside the file.** Zoom, pan to the right, pan up, and depth. They are kept in the library's index, as a grade is. The file stays as uploaded.

**The framing is in the interleaving.** The shader knows which view a sub-pixel shows. It now also asks which place of that view:

```
place = 0.5 + (s - 0.5) / zoom - pan
place.x += depth * (v / (views - 1) - 0.5)
```

**Every view is framed alike.** So the scene keeps its depth. The depth shifts each view by its distance from the middle one.

**A positive depth comes towards us.** It counts the views as shown, so a quilt with its views reversed behaves the same.

**Outside the picture is black.** A view never shows its neighbour in the quilt. Below a zoom of 1, the picture has black around it.

**A quilt without a framing is drawn as before.** Pixel for pixel, so the tests against the processor's interleaving hold.

**A graded quilt is graded once, then framed as a plain one.** We first drew the grade again at each step. On the Pi, a step took 0.2 seconds with the tools that look around, and the mouse lagged. Now the first step after a change of the grade grades the whole quilt into a texture, in about 210 ms, and each further step takes 23 ms, as for any quilt.

**A change of the grade is still drawn straight.** Grading the whole quilt at each step of a grade's slider would cost the 210 ms each time. So a framed quilt has two ways to be drawn, and the grade drawn last tells which.

**Videos too.** A quilt video takes the framing from its next frame, without starting again. The tab shows its first frame.

**Not hologram videos.** They are interleaved already, and have no views.

**It follows the medium.** In the playlist, after a restart, under another name. A graded copy takes it too: the framing is not in its pixels. An upload of the same name drops it.

## Measured

On a Pi 5, off screen, with a quilt of 3360 x 3360 for a Portrait:

| Step | Time |
|---|---|
| A framing, no grade | 23 ms |
| A framing, graded, after the first two steps | 23 ms |
| The whole quilt graded, once per grade | about 210 ms |
| A grade on a framed quilt, light and colour | about 60 ms |
| A grade on a framed quilt, a tool that looks around | about 135 ms |
| The middle view, graded, as a JPEG | about 0.1 s |

## Left Out

**Rotation.** A fourth gesture, and a hologram turned is seldom wanted.

**A framing saved into the pixels.** A graded copy keeps the whole picture and the numbers.

**A badge in the library.** A medium does not say that it is framed. The tab does.

**Bokeh.** We discussed it first. It needs a depth map of each quilt, and is a pull request of its own.

## Open Items

- The depth's sign was worked out from the test quilts' cameras, not yet judged by eye on the Portrait.
- A grade's slider on a framed quilt is about four times slower than on the whole picture.

"""Tests the framings: their values, and the GPU's framing, off screen, skipped without EGL and OpenGL ES 3."""

import unittest

import numpy as np

from holo_pi.framing import RANGES, Framing, view_of
from holo_pi.grade import Grade
from test_grade import VIEW, quilt_of
from test_holo_pi import PORTRAIT, numbered_quilt

try:
    from test_gl import CALIBRATION, OFFSCREEN  # The same: a second context would take the place of the first.
except unittest.SkipTest as skipped:  # No GPU, or no EGL: e.g. a computer without a graphics driver.
    OFFSCREEN, NO_GPU = None, str(skipped)
else:
    NO_GPU = ""

try:
    import av
except ImportError:
    av = None

BLUE = 100  # The blue of the test view: on every pixel of the picture, so that black is outside of it.


def ramp_view():
    """A view whose red rises from the left to the right, and whose green rises from the top to the bottom."""
    y, x = np.mgrid[0:VIEW[1], 0:VIEW[0]]
    return np.stack([x * 255 // (VIEW[0] - 1), y * 255 // (VIEW[1] - 1), np.full_like(x, BLUE)], -1)


class FramingTest(unittest.TestCase):
    def test_a_framing_at_its_defaults_changes_nothing_and_is_not_kept(self):
        framing = Framing.of({})
        self.assertFalse(framing.changes)
        self.assertIsNone(framing.kept)
        self.assertEqual(framing.full, {"zoom": 1, "pan_x": 0, "pan_y": 0, "depth": 0})
        self.assertEqual(framing, Framing.of(None))

    def test_keeps_what_differs_from_the_defaults(self):
        framing = Framing.of({"zoom": 2, "pan_x": 0, "depth": -0.1, "unknown": 5})
        self.assertTrue(framing.changes)
        self.assertEqual(framing.kept, {"zoom": 2, "depth": -0.1})
        self.assertEqual(Framing.of(framing.kept), framing)
        self.assertEqual(framing.uniform, (2, 0, 0, -0.1))

    def test_puts_the_values_in_their_ranges(self):
        framing = Framing.of({"zoom": 100, "pan_x": -7, "pan_y": float("nan"), "depth": "deep"})
        self.assertEqual(framing, Framing(zoom=RANGES["zoom"][1], pan_x=RANGES["pan_x"][0]))

    def test_view_0_is_at_the_bottom_left(self):
        quilt = numbered_quilt()
        for index in (0, 7, 8, 47):
            view = view_of(quilt, PORTRAIT, index)
            self.assertEqual((view.shape, int(view.min()), int(view.max())), ((56, 42, 3), index + 1, index + 1))


@unittest.skipIf(OFFSCREEN is None, f"no OpenGL ES 3 off screen: {NO_GPU}")
class GpuFramingTest(unittest.TestCase):
    renderer = OFFSCREEN and OFFSCREEN.renderer

    @classmethod
    def setUpClass(cls):
        # The view each sub-pixel of the screen shows, from 0, as a share of the way from the first to the last.
        cls.renderer.quilt(numbered_quilt(), PORTRAIT, CALIBRATION)
        cls.shown = cls.renderer.read().astype(int)
        cls.across = (cls.shown - 1) / (PORTRAIT.views - 1) - 0.5

    def draw(self, framing=None, quilt=None, **options):
        self.renderer.quilt(quilt_of(ramp_view()) if quilt is None else quilt, PORTRAIT, CALIBRATION, framing=framing,
                            **options)
        return self.renderer.read().astype(int)

    def expected(self, framing):
        """The hologram of the ramps with a framing, by framing.py's formula, and where it shows the picture."""
        height, width = CALIBRATION.height, CALIBRATION.width
        y, x = np.mgrid[0:height, 0:width]
        x = 0.5 + ((x + 0.5) / width - 0.5) / framing.zoom - framing.pan_x
        y = 0.5 + (1 - (y + 0.5) / height - 0.5) / framing.zoom - framing.pan_y
        x = x[..., None] + framing.depth * self.across
        inside = (x >= 0) & (x <= 1) & ((y >= 0) & (y <= 1))[..., None]
        # A pixel's centre has its value: red k * 255 / 59 at k + 0.5 of 60, green from the top.
        red = np.clip((x[..., 0] * VIEW[0] - 0.5) / (VIEW[0] - 1), 0, 1) * 255
        green = np.clip(((1 - y) * VIEW[1] - 0.5) / (VIEW[1] - 1), 0, 1) * 255
        return np.stack([red, green, np.full_like(red, BLUE)], -1) * inside, inside

    def assert_framed(self, drawn, framing, levels=4, mean=1.2):
        expected, inside = self.expected(framing)
        difference = np.abs(drawn - expected)
        self.assertGreaterEqual((difference <= levels).mean(), 0.99)
        self.assertLess(difference[inside].mean(), mean)  # Half a pixel of a view off would be 2.2.
        return inside

    def test_a_framing_that_changes_nothing_shows_the_quilt_as_it_is(self):
        np.testing.assert_array_equal(self.draw(Framing()), self.draw())

    def test_zooms_in_and_pans(self):
        framing = Framing(zoom=2, pan_x=0.1, pan_y=-0.15)
        inside = self.assert_framed(self.draw(framing), framing)
        self.assertTrue(inside.all())

    def test_a_smaller_picture_has_black_around_it(self):
        framing = Framing(zoom=0.5, pan_x=0.2)
        drawn = self.draw(framing)
        inside = self.assert_framed(drawn, framing)
        self.assertTrue(0.2 < inside.mean() < 0.3)
        self.assertEqual(int(drawn[~inside].max()), 0)

    def test_the_depth_shifts_each_view_by_its_distance_from_the_middle(self):
        framing = Framing(depth=0.3)
        drawn = self.draw(framing)
        self.assert_framed(drawn, framing)
        # The first view is shifted to one side by half the depth, the last to the other: not what no depth shows.
        plain = self.draw()
        first, last = self.shown[..., 0] == 1, self.shown[..., 0] == PORTRAIT.views
        shift = (drawn[..., 0] - plain[..., 0])[:, 400:1100]  # Away from the edges, where the ramp ends.
        self.assertAlmostEqual(shift[first[:, 400:1100]].mean(), -0.15 * 255 * 60 / 59, delta=2)
        self.assertAlmostEqual(shift[last[:, 400:1100]].mean(), 0.15 * 255 * 60 / 59, delta=2)

    def test_the_depth_follows_the_views_as_shown_not_as_kept(self):
        # Every view is the same, so the other order shows the same hologram: the shift is by the view shown.
        framing = Framing(zoom=1.5, depth=0.2)
        # But for the rounding: another place in the quilt is read.
        self.assertLessEqual(np.abs(self.draw(framing, reverse=True) - self.draw(framing)).max(), 1)

    def test_a_view_never_shows_its_neighbour(self):
        drawn = self.draw(Framing(zoom=0.7, pan_x=0.4, pan_y=-0.3, depth=0.5), numbered_quilt())
        self.assertTrue(((drawn == 0) | (drawn == self.shown)).all())
        self.assertTrue(0.1 < (drawn == 0).mean() < 0.9)

    def test_another_framing_of_the_same_quilt_is_not_uploaded_again(self):
        quilt = quilt_of(ramp_view())
        self.draw(Framing(zoom=2), quilt)
        turn = self.renderer.turn
        framing = Framing(zoom=3, pan_x=0.1)
        self.assert_framed(self.draw(framing, quilt), framing)
        self.assertEqual(self.renderer.turn, turn)
        self.draw(Framing(zoom=3), quilt.copy())  # Another picture.
        self.assertNotEqual(self.renderer.turn, turn)

    def test_frames_a_graded_quilt_as_one_that_is_not(self):
        for framing in (Framing(zoom=2, pan_x=0.1, pan_y=-0.15), Framing(zoom=0.6, depth=0.3)):
            graded = self.draw(framing, grade=Grade.of({"exposure": 1e-4}))
            self.assertLessEqual(np.abs(graded - self.draw(framing)).max(), 2)

    def test_what_is_outside_a_graded_picture_stays_black(self):
        framing = Framing(zoom=0.5)
        drawn = self.draw(framing, grade=Grade.of({"blacks": 100, "exposure": 1}))
        _, inside = self.expected(framing)
        self.assertEqual(int(drawn[~inside].max()), 0)
        self.assertGreater(int(drawn[..., 2][inside[..., 2]].min()), 0)  # Its blue, which every pixel has.

    def test_the_tools_that_look_around_follow_the_framing(self):
        quilt, grade = quilt_of(ramp_view()), Grade.of({"sharpness": 1e-4, "shadows": 1e-4})
        framing = Framing(zoom=2, pan_x=0.1)
        self.assert_framed(self.draw(framing, quilt, grade=grade), framing)
        graded = self.renderer.graded
        self.assertIsNone(graded.whole_quilt)

    def test_the_steps_of_a_framing_draw_the_quilt_graded_once(self):
        quilt = quilt_of(ramp_view())
        grade, other = Grade.of({"exposure": 1e-4}), Grade.of({"exposure": 2e-4, "sharpness": 1e-4})
        steps = [Framing(zoom=2, pan_x=0.1), Framing(zoom=0.8, depth=0.2), Framing(zoom=1.5, pan_y=-0.2)]
        direct = self.draw(steps[0], quilt, grade=grade)
        graded = self.renderer.graded
        self.assertIsNone(graded.whole_quilt)  # A first drawing, or another grade: straight from the tones.
        # The framing changes and the grade stays: the whole quilt is graded once, and looks the same.
        for framing in steps[1:]:
            self.assert_framed(self.draw(framing, quilt, grade=grade), framing)
        whole, textures = graded.whole_of, list(graded.textures)
        self.assertIsNotNone(graded.whole_quilt)
        self.assertLessEqual(np.abs(self.draw(steps[0], quilt, grade=grade) - direct).max(), 2)
        self.assertIs(graded.whole_of, whole)
        # Another grade is drawn straight again, then graded whole at the next step of the framing, in the same
        # texture: nothing piles up, also with the tools that look around made meanwhile.
        self.assert_framed(self.draw(steps[0], quilt, grade=other), steps[0])
        self.assertIs(graded.whole_of, whole)
        self.assert_framed(self.draw(steps[1], quilt, grade=other), steps[1])
        self.assertIsNot(graded.whole_of, whole)
        self.assertIs(self.renderer.graded, graded)
        self.assertEqual(len(graded.textures), len(textures) + 1)  # The around, of the quilt's size.
        # Back to the whole picture: as one never framed, and framed again.
        unframed = self.draw(None, quilt, grade=grade)
        self.assertLessEqual(np.abs(unframed - self.draw(None, quilt)).max(), 1)
        self.assert_framed(self.draw(steps[2], quilt, grade=grade), steps[2])

    def test_sharpens_a_framed_quilt(self):
        view = np.full((VIEW[1], VIEW[0], 3), 60, np.uint8)
        view[:, VIEW[0] // 2:] = 160  # An edge down its middle.
        framing = Framing(zoom=2)
        plain = self.draw(framing, quilt_of(view))
        sharp = self.draw(framing, quilt_of(view), grade=Grade.of({"sharpness": 100}))
        self.assertLess(sharp.min(), plain.min())
        self.assertGreater(sharp.max(), plain.max())

    @unittest.skipIf(av is None, "no PyAV")
    def test_frames_a_video_frame(self):
        frame = av.VideoFrame.from_ndarray(quilt_of(ramp_view()), format="rgb24").reformat(format="yuv420p")
        framing = Framing(zoom=2, pan_x=0.1, depth=0.1)
        self.renderer.quilt_frame(frame, PORTRAIT, CALIBRATION, framing=framing)
        # The colour of a video is kept for 2 x 2 pixels, and its conversion is not exact.
        self.assert_framed(self.renderer.read().astype(int), framing, levels=8, mean=3)
        small = Framing(zoom=0.5)
        self.renderer.quilt_frame(frame, PORTRAIT, CALIBRATION, framing=small)
        _, inside = self.expected(small)
        self.assertEqual(int(self.renderer.read()[~inside].max()), 0)


if __name__ == "__main__":
    unittest.main()

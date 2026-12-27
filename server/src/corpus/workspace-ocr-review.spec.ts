import { workspaceReviewPages } from './workspace-ocr-review';

it('marks questionable layouts independently of confidence, suppresses approved flags and never exposes provenance', () => {
  const rows = [97, 91, 66, null, 94, 88.3, 90].map((confidence, index) => ({
    pageNumber: index + 1,
    confidence,
    revision: index === 1 ? 1 : 0,
  }));
  expect(
    workspaceReviewPages(rows, {
      warnings: [
        'OCR_REVIEW_PAGE:1',
        'OCR_REVIEW_PAGE:2',
        'OCR_REVIEW_PAGE:72',
        'not-a-page',
      ],
      enginePath: 'unavailable',
    }),
  ).toEqual([1, 3, 4, 6]);
  expect(workspaceReviewPages(rows, null)).toEqual([3, 4, 6]);
});

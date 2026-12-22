# list-scroll-test

Does a long React Native list hold still while earlier rows join it? A made-up diary loads in pages of 56 days as you scroll back, in a `FlatList` the usual way up (`maintainVisibleContentPosition`) and upside down (`inverted`).

`driver/` moves the list with a finger in an iPhone simulator while `modules/ruler` writes, on every frame, where each row is about to be drawn. Buttons decide when a page lands: after a wait, 150 ms into a glide or a drag, or once the list is pulled past its top. A film can be made as well; every row and the header carry their number as 16 dark or light cells, so it can be read frame by frame.

Run it from the Actions tab (`scroll`). The plan is a JSON list, one Mac per entry:

    ["flip:flip+glide:testFlicks flip:flip:testRest", "usual:glide:testFlicks:film"]

Each run pushes its numbers to `results/<run>-<job>` branches.

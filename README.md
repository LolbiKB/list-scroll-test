# list-scroll-test

Does a long React Native list hold still while earlier rows join it? A made-up diary loads in pages of 56 days as you scroll back, in a `FlatList` the usual way up (`maintainVisibleContentPosition`) and upside down (`inverted`).

`driver/` moves the list with a finger in an iPhone simulator while the screen is recorded. Every row and the header carry their number as 16 dark or light cells, so a recording can be read frame by frame.

Run it from the Actions tab (`scroll`). The plan is a JSON list, one Mac per entry:

    ["flip:flip:testSlowFlicks flip:flip:testRest", "usual:none:testSlowFlicks"]

Each run pushes its recordings to `results/<run>-<job>` branches.

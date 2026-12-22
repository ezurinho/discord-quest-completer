'use strict';

// The paste bound is one number for the build, the check and their tests.
// The wall is 1,300 lines. The build keeps at least 25 free lines for the next
// feature; tools/build.test.js fails when the room runs out.
module.exports = 1300;

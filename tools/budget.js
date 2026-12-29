'use strict';

// The paste bound is one number for the build, the check and their tests.
// The wall is 1,600 lines. The repo agent core added 266 lines; the build
// keeps at least 25 free lines for the next feature and tools/build.test.js
// fails when the room runs out.
module.exports = 1600;

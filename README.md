# Nightshift

A listening room for the late hours, in the browser: https://yashrajsharmacode.github.io/nightshift/

![The room at night](room.webp)

Everything in the room is a control.

- **Records**: over 13,000 songs from the official channels of the labels, sorted from old Hindi and ghazal to lo-fi and live sessions, with picks that learn from what you play. Free albums play from start to end, and the speakers move to their sound. "No adverts" keeps to free albums and live radio.
- **Radio**: a dial with static between the stations, a band for each kind of music, and search across the world's stations.
- **Window**: rain, a fan, crickets and a passing train, any hour of the day outside, and a sleep timer.
- **Diary**: write down the night with what was playing, and send one page to a friend as a link.
- **Stamps**: sixteen small things to find.

What you keep stays on your device. There is no account and no server of ours. A shared link carries its own page inside it.

`library.json` grows by itself: a workflow runs every night, adds new songs, drops the ones that are gone and replaces stations that stopped answering.

No build step. `npm test` runs the tests, `npm start` serves the folder, `npm run gather` refreshes the library.

## Thanks

- Songs play in YouTube's own player, from the public feeds of the channels that own them
- [Radio Browser](https://www.radio-browser.info/) for the open station book
- [Internet Archive](https://archive.org/details/netlabels) and the artists there who give their records away under Creative Commons licences
- [three.js](https://threejs.org/) (MIT), [Jost](https://github.com/indestructible-type/Jost) and [Oleo Script](https://github.com/googlefonts/oleo) (SIL Open Font License)

Code under the MIT License. The music belongs to the people who made it.

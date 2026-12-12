// Elf radio lines, by mode and stage. Placeholders:
//   {city} last stop   {next} next stop   {town} home town   {house} "the Smith house" / "your house"
//   {miles} distance left   {kid} a kid still awake   {sleeper} a kid already asleep
// A line is only used when every placeholder in it can be filled.
(function (global) {
  'use strict';

  global.MESSAGES = {
    santa: {
      idle: [
        'Reindeer check complete. All nine are ready to fly.',
        'Santa is testing the sleigh over {city}.',
        'Next stop on the practice flight: {next}.',
        'The elves have wrapped 4,812 presents so far today.',
        'Mrs. Claus says the cocoa is ready when Santa gets back.',
        'The Nice List was updated a few minutes ago.'
      ],
      far: [
        'Santa just left {city}. Next stop: {next}.',
        'Sleigh speed is good. Rudolph\'s nose is at full brightness.',
        'Santa is {miles} from {town} and heading your way.',
        'Elf control tower: skies are clear on the way to {town}.',
        '{kid}, the elves say now is a good time for pyjamas.'
      ],
      mid: [
        'Santa was just seen over {city}.',
        'Only {miles} to {town}. Time to brush teeth!',
        'Elf radio to {house}: is everyone in bed yet?',
        '{kid} is still showing as awake on Santa\'s screen.',
        '{sleeper} is asleep. Nice work, {sleeper}!',
        'Next stop before {town}: {next}.'
      ],
      near: [
        'Santa is almost at {town}! Lights out!',
        'The sleigh is slowing down for landing near {house}.',
        'Dasher reports: {miles} to go.',
        '{kid}, Santa\'s screen still says AWAKE. Quick, into bed!',
        'The reindeer are looking for {house}.'
      ],
      circling: [
        'Santa is circling above {town}. He cannot land yet.',
        'Rudolph spotted a light still on at {house}.',
        '{kid} is still awake. Santa is waiting.',
        'The reindeer are getting tired of flying in circles!',
        'Santa may have to come back later if everyone is not asleep soon.'
      ],
      landed: [
        'Shh. Santa is at {house}.',
        'All quiet in {town}. Well done, everyone.'
      ]
    },
    scout: {
      idle: [
        'Scout elves are checking bedtimes all over the world.',
        'Scout report from {city}: most kids are in bed on time.',
        'Next town on patrol: {next}.',
        'Santa reads every scout report before Christmas Eve.',
        'The Nice List was updated a few minutes ago.',
        'The elves have wrapped 4,812 presents so far today.'
      ],
      far: [
        'Scout elf Pip just left {city}. Next: {next}.',
        'Pip is {miles} from {town} and on the way.',
        'Tonight\'s patrol includes {house}.',
        '{kid}, Pip will be checking your bed tonight.',
        'Pip\'s lantern is lit and the notebook is ready.'
      ],
      mid: [
        'Pip was just seen over {city}.',
        'Only {miles} to {town}. Time to brush teeth!',
        'Scout report so far tonight: lots of kids in bed on time.',
        '{kid} is still showing as awake.',
        '{sleeper} is asleep already. That goes in the report!',
        'Next stop before {town}: {next}.'
      ],
      near: [
        'Pip is almost over {town}! Lights out!',
        'Pip is getting the notebook ready for {house}.',
        '{kid}, the scout\'s screen still says AWAKE. Quick, into bed!',
        'Only {miles} to go.'
      ],
      circling: [
        'Pip is flying over {house} right now.',
        'Pip can see a light still on at {house}.',
        '{kid} is still awake. Pip is writing that down...',
        'Pip will stay until everyone is asleep, then report to Santa.'
      ],
      landed: [
        'Report sent to Santa: everyone at {house} is asleep.',
        'Good night, {town}. Pip is flying back to the North Pole.'
      ]
    }
  };
})(window);

// The original four pages and fields. Required fields are marked;
// everything else is optional and labelled as such.
export const PAGES = [
  {
    number: 1,
    eyebrow: '01 / Basics',
    title: 'Start with the essentials',
    description: 'A few details help us understand who is sharing this perspective.',
    fields: [
      { name: 'firstName', label: 'First name', required: true, autocomplete: 'given-name' },
      { name: 'lastName', label: 'Last name', required: true, autocomplete: 'family-name' },
      { name: 'nickname', label: 'Nickname' },
      { name: 'age', label: 'Age or age range' },
      { name: 'gender', label: 'Gender' },
      { name: 'countryOfResidence', label: 'Country of residence', required: true, autocomplete: 'country-name' },
    ],
  },
  {
    number: 2,
    eyebrow: '02 / Place',
    title: 'Tell us where you are',
    description: 'Location context helps us read preferences with more nuance.',
    fields: [
      { name: 'country', label: 'Country', required: true, autocomplete: 'country-name' },
      { name: 'callingCode', label: 'Country calling code', placeholder: 'e.g. +254' },
      { name: 'region', label: 'Region / state / province' },
      { name: 'city', label: 'City' },
      { name: 'postalCode', label: 'ZIP / postal code' },
      { name: 'language', label: 'Preferred language' },
      { name: 'timezone', label: 'Time zone', placeholder: 'e.g. Africa/Nairobi' },
    ],
  },
  {
    number: 3,
    eyebrow: '03 / Favourites',
    title: 'Make it personal',
    description: 'The little things say a lot. Share only what feels right.',
    fields: [
      { name: 'favouriteColour', label: 'Favourite colour' },
      { name: 'favouriteCity', label: 'Favourite city' },
      { name: 'favouriteCountry', label: 'Favourite country' },
      { name: 'favouriteAnimal', label: 'Favourite animal or pet' },
      { name: 'favouriteFood', label: 'Favourite food' },
      { name: 'favouriteMusic', label: 'Favourite music genre' },
      { name: 'favouriteSport', label: 'Favourite sport' },
      { name: 'favouriteHobbies', label: 'Favourite hobbies' },
      { name: 'favouriteSeason', label: 'Favourite season' },
    ],
  },
  {
    number: 4,
    eyebrow: '04 / More',
    title: 'Final details & review',
    description: 'Add any final details, check your answers, then submit.',
    fields: [
      { name: 'education', label: 'Educational level' },
      { name: 'occupation', label: 'Occupation or profession' },
      { name: 'interests', label: 'Personal interests' },
      { name: 'favouriteTechnology', label: 'Favourite technology' },
      { name: 'socialActivities', label: 'Preferred social activities' },
      { name: 'comments', label: 'Additional comments', area: true },
    ],
  },
];

export const ALL_FIELD_NAMES = PAGES.flatMap((page) => page.fields.map((field) => field.name));

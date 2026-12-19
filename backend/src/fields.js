// Single source of truth for the four pages and their original fields.
// Required fields are marked; everything else is optional.
export const PAGES = {
  1: {
    title: 'Basics',
    fields: [
      { name: 'firstName', label: 'First name', required: true },
      { name: 'lastName', label: 'Last name', required: true },
      { name: 'nickname', label: 'Nickname' },
      { name: 'age', label: 'Age or age range' },
      { name: 'gender', label: 'Gender' },
      { name: 'countryOfResidence', label: 'Country of residence', required: true },
    ],
  },
  2: {
    title: 'Place',
    fields: [
      { name: 'country', label: 'Country', required: true },
      { name: 'callingCode', label: 'Country calling code' },
      { name: 'region', label: 'Region / state / province' },
      { name: 'city', label: 'City' },
      { name: 'postalCode', label: 'ZIP / postal code' },
      { name: 'language', label: 'Preferred language' },
      { name: 'timezone', label: 'Time zone' },
    ],
  },
  3: {
    title: 'Favourites',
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
  4: {
    title: 'More',
    fields: [
      { name: 'education', label: 'Educational level' },
      { name: 'occupation', label: 'Occupation or profession' },
      { name: 'interests', label: 'Personal interests' },
      { name: 'favouriteTechnology', label: 'Favourite technology' },
      { name: 'socialActivities', label: 'Preferred social activities' },
      { name: 'comments', label: 'Additional comments', max: 2000 },
    ],
  },
};

export const PAGE_NUMBERS = [1, 2, 3, 4];

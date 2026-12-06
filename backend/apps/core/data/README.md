# Kyrgyzstan address suggestions

The compressed directory contains public street names and mapped house numbers for Bishkek, Osh, and Karakol. It is derived from [Geofabrik's Kyrgyzstan extract](https://download.geofabrik.de/asia/kyrgyzstan.html). © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).

To refresh the directory, install `osmium` in a separate environment, download the latest Kyrgyzstan PBF extract, and run `python backend/apps/core/data/build_address_directory.py /path/to/kyrgyzstan.osm.pbf`. The app reads the resulting file locally.

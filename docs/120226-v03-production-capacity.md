# Processing capacity by machine level

Each cell shows **gross units / expected good units per game minute** for one continuously supplied machine. The table uses the default 5% level 1 defect setting, working equipment, a clear output, and no speed research. Actual deliveries also depend on inputs, transport, and downstream capacity.

Each upgrade reduces the previous defect chance by 20%, 35%, 50%, and 70%, respectively. Across levels 1–5 the chances are 5%, 4%, 2.6%, 1.3%, and 0.39%. The same reductions apply to practice overrides. Defects off gives a 100% yield at every level.

Gross rate = units per batch × 60 × ticks per second ÷ ticks per batch. The simulation rounds cycle duration up to the next whole tick after applying level and research speed. Expected good rate = gross rate × (1 − effective defect chance).

| Machine | Output | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
|---|---|---:|---:|---:|---:|---:|
| Melter | Steel billet | 30.00 / 28.50 | 37.50 / 36.00 | 42.86 / 41.74 | 50.00 / 49.35 | 60.00 / 59.77 |
| Roller | Steel sheet | 20.00 / 19.00 | 25.00 / 24.00 | 30.00 / 29.22 | 33.33 / 32.90 | 40.00 / 39.84 |
| Rod drawer | Steel rod | 30.00 / 28.50 | 37.50 / 36.00 | 42.86 / 41.74 | 50.00 / 49.35 | 60.00 / 59.77 |
| Bolt header | Bolt | 120.00 / 114.00 | 150.00 / 144.00 | 171.43 / 166.97 | 200.00 / 197.40 | 240.00 / 239.06 |
| Welder | Frame | 12.00 / 11.40 | 15.00 / 14.40 | 17.65 / 17.19 | 20.69 / 20.42 | 24.00 / 23.91 |
| Assembly bench | Storage shelf | 15.00 / 14.25 | 18.75 / 18.00 | 22.22 / 21.64 | 26.09 / 25.75 | 30.00 / 29.88 |
| Sawmill | Plank | 60.00 / 57.00 | 75.00 / 72.00 | 90.00 / 87.66 | 100.00 / 98.70 | 120.00 / 119.53 |
| Glue cooker | Glue | 20.00 / 19.00 | 25.00 / 24.00 | 30.00 / 29.22 | 33.33 / 32.90 | 40.00 / 39.84 |
| Board press | Board | 15.00 / 14.25 | 18.75 / 18.00 | 22.22 / 21.64 | 26.09 / 25.75 | 30.00 / 29.88 |
| Assembly bench | Chair | 10.00 / 9.50 | 12.50 / 12.00 | 15.00 / 14.61 | 17.14 / 16.92 | 20.00 / 19.92 |
| Assembly bench | Desk | 7.50 / 7.13 | 9.38 / 9.00 | 11.11 / 10.82 | 13.04 / 12.87 | 15.00 / 14.94 |
| Wire drawer | Copper wire | 90.00 / 85.50 | 112.50 / 108.00 | 128.57 / 125.23 | 150.00 / 148.05 | 180.00 / 179.30 |
| Injection molder | Plastic casing | 20.00 / 19.00 | 25.00 / 24.00 | 30.00 / 29.22 | 33.33 / 32.90 | 40.00 / 39.84 |
| Motor winder | Electric motor | 12.00 / 11.40 | 15.00 / 14.40 | 17.65 / 17.19 | 20.69 / 20.42 | 24.00 / 23.91 |
| Crystal furnace | Silicon wafer | 15.00 / 14.25 | 18.75 / 18.00 | 22.22 / 21.64 | 26.09 / 25.75 | 30.00 / 29.88 |
| Chip fab | Chip | 40.00 / 38.00 | 50.00 / 48.00 | 60.00 / 58.44 | 68.57 / 67.68 | 80.00 / 79.69 |
| Board printer | Circuit board | 12.00 / 11.40 | 15.00 / 14.40 | 17.65 / 17.19 | 20.69 / 20.42 | 24.00 / 23.91 |
| Electronics bench | Desk fan | 10.00 / 9.50 | 12.50 / 12.00 | 15.00 / 14.61 | 17.14 / 16.92 | 20.00 / 19.92 |
| Electronics bench | Radio | 10.00 / 9.50 | 12.50 / 12.00 | 15.00 / 14.61 | 17.14 / 16.92 | 20.00 / 19.92 |
| Electronics bench | Laptop | 6.00 / 5.70 | 7.50 / 7.20 | 8.96 / 8.72 | 10.34 / 10.21 | 12.00 / 11.95 |
| Smelter | Aluminium ingot | 20.00 / 19.00 | 25.00 / 24.00 | 30.00 / 29.22 | 33.33 / 32.90 | 40.00 / 39.84 |
| Cell line | Battery cell | 20.00 / 19.00 | 25.00 / 24.00 | 30.00 / 29.22 | 33.33 / 32.90 | 40.00 / 39.84 |
| Tire press | Tire | 15.00 / 14.25 | 18.75 / 18.00 | 22.22 / 21.64 | 26.09 / 25.75 | 30.00 / 29.88 |
| Pack assembler | Battery pack | 7.50 / 7.13 | 9.38 / 9.00 | 11.11 / 10.82 | 13.04 / 12.87 | 15.00 / 14.94 |
| Servo bench | Servo | 12.00 / 11.40 | 15.00 / 14.40 | 17.65 / 17.19 | 20.69 / 20.42 | 24.00 / 23.91 |
| Chassis jig | Chassis | 6.00 / 5.70 | 7.50 / 7.20 | 8.96 / 8.72 | 10.34 / 10.21 | 12.00 / 11.95 |
| Final assembly line | E-scooter | 6.00 / 5.70 | 7.50 / 7.20 | 8.96 / 8.72 | 10.34 / 10.21 | 12.00 / 11.95 |
| Final assembly line | Robot arm | 5.00 / 4.75 | 6.25 / 6.00 | 7.50 / 7.30 | 8.70 / 8.58 | 10.00 / 9.96 |
| Final assembly line | E-car | 3.00 / 2.85 | 3.75 / 3.60 | 4.48 / 4.36 | 5.22 / 5.15 | 6.00 / 5.98 |

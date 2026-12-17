"""Code-made flashcards with the syllabus unit each belongs to, for measuring the topic tagger (measure_tagging.py).

Written for this purpose, before any score was seen; nothing here comes from a person's file. One card a line: unit | topic | question.
The unit "-" means that no unit of that syllabus fits. TUNE is for choosing the thresholds in agents/tagger.py; HELD is only for reporting.
The Hindi and Telugu cards were not reviewed by a native speaker.
"""
JEE, GATE = "jee_main.2027", "gate_cs.2027"
J = {"m": "jee-math-", "p": "jee-phys-", "c": "jee-chem-", "a": "gate-ga-", "g": "gate-cs-"}


def _cards(text):
    rows = [[x.strip() for x in line.split("|", 2)] for line in text.strip().splitlines()]
    return [{"unit": None if u == "-" else J[u[0]] + u[1:], "topic": t, "q": q} for u, t, q in rows]


_TUNE_JEE = """
m01 | Equivalence relations | When is a relation reflexive, symmetric and transitive?
m02 | Argand plane | What does the modulus of z represent on the plane?
m03 | Inverse of a matrix | When does a square matrix have no inverse?
m04 | Counting arrangements | In how many ways can 5 people sit in a row?
m05 | General term of an expansion | What is the (r+1)th term of (a + b)^n?
m06 | Geometric progression | What is the sum to infinity when |r| < 1?
m07 | Chain rule | How do you differentiate f(g(x))?
m08 | Integration by parts | What is the integral of u dv?
m09 | Separation of variables | How is dy/dx = f(x)g(y) solved?
m10 | Ellipse | What is the eccentricity of x²/a² + y²/b² = 1?
m11 | Skew lines | How do you find the shortest distance between two skew lines?
m12 | Dot product | What does a · b = 0 say about two non-zero vectors?
- | Mughal administration | What was the mansabdari system?
m13 | Bayes' theorem | How is a conditional probability reversed?
m14 | Inverse trigonometric functions | What is the principal value branch of sin⁻¹x?
p01 | Significant figures | How many significant figures are in 0.00450?
p02 | Projectile motion | At what angle is the horizontal range greatest?
p03 | Friction | Why is limiting static friction larger than kinetic friction?
p04 | Elastic collisions | Which quantities are conserved when two balls collide elastically?
p05 | Moment of inertia | What is the parallel axes theorem?
p06 | Escape velocity | What speed must a rocket have to leave the Earth for good?
p07 | Surface tension | Why does water rise in a thin capillary tube?
p08 | Carnot engine | What is the greatest possible efficiency between two reservoirs?
p09 | Mean free path | How is the rms speed of gas molecules related to temperature?
p10 | Simple harmonic motion | What is the time period of a simple pendulum?
- | Photosynthesis | Where do the light reactions take place in a chloroplast?
p11 | Gauss's law | What is the field outside a uniformly charged shell?
p12 | Wheatstone bridge | What is the balance condition of the bridge?
p13 | Biot-Savart law | What is the field at the centre of a circular current loop?
p14 | Lenz's law | In which direction does an induced current flow?
p15 | Electromagnetic spectrum | Which waves have a longer wavelength than infrared?
p16 | Young's double slit | How does fringe width depend on slit separation?
p17 | Photoelectric effect | What is the stopping potential?
p18 | Radioactive decay | What is the half-life of a nucleus?
p19 | p-n junction | What happens to the depletion layer in reverse bias?
p20 | Vernier callipers | How do you find the diameter of a small sphere with callipers?
c01 | Mole concept | How many particles are in one mole?
c02 | Quantum numbers | What does the azimuthal quantum number describe?
c03 | VSEPR theory | Why is the water molecule bent?
c04 | Hess's law | Why does enthalpy change not depend on the path of a reaction?
- | Inflation | What does the consumer price index measure?
c05 | Raoult's law | How does a non-volatile solute change the vapour pressure?
c06 | Buffer solutions | How does a buffer resist a change in pH?
c07 | Nernst equation | How does the electrode potential depend on concentration?
c08 | Order of reaction | What are the units of the rate constant of a first order reaction?
c09 | Ionisation enthalpy | Why does it increase across a period?
c10 | Halogens | Why is fluorine the strongest oxidising agent in group 17?
c11 | Lanthanoid contraction | Why do zirconium and hafnium have almost equal radii?
c12 | Ligands | What is the coordination number in [Co(NH3)6]3+?
c13 | Chromatography | What does the Rf value measure?
c14 | Inductive effect | How do alkyl groups stabilise a carbocation?
c15 | Alkenes | What is Markovnikov's rule?
c16 | SN1 and SN2 reactions | Why do tertiary alkyl halides react by SN1?
c17 | Aldehydes and ketones | Which test tells an aldehyde from a ketone?
c18 | Diazonium salts | How is an azo dye made from aniline?
c19 | Proteins | What bond joins two amino acids?
c20 | Salt analysis | Which group reagent precipitates Cu²⁺ in qualitative analysis?
- | Federalism in India | Which list of the Constitution holds shared subjects?
"""

_HELD_JEE = """
m01 | Onto functions | When is a function surjective?
m02 | Discriminant | What does b² − 4ac tell you about the roots?
m03 | Cramer's rule | How are three linear equations in three unknowns solved with determinants?
m04 | Selections | How many committees of 3 can be chosen from 8 people?
m05 | Middle term | Which is the middle term when n is even in (x + y)^n?
m06 | Arithmetic mean | What is the relation between AM and GM of two positive numbers?
m07 | Maxima and minima | What does the second derivative test show?
m08 | Area under a curve | How is the area between y = x² and the x-axis found?
m09 | Integrating factor | How do you solve dy/dx + Py = Q?
m10 | Parabola | Where is the focus of y² = 4ax?
m11 | Direction cosines | What is the sum of the squares of l, m and n?
m12 | Cross product | What is the area of a parallelogram with sides a and b given as vectors?
- | Harappan cities | What was the Great Bath used for?
m13 | Standard deviation | How does the variance change when every value is doubled?
m14 | Compound angles | What is the expansion of sin(A + B)?
p01 | Dimensional analysis | What are the dimensions of force?
p02 | Relative velocity | How fast does one train appear to move when seen from another?
p03 | Newton's third law | Why does a gun recoil when fired?
p04 | Work-energy theorem | How is the net work on a body related to its speed?
p05 | Torque | What is the angular momentum of a spinning disc when no torque acts?
p06 | Kepler's laws | How does the orbital period of a satellite depend on its radius?
p07 | Young's modulus | What is the ratio of stress to strain in a stretched wire?
p08 | Adiabatic process | What happens to temperature when a gas expands with no heat exchange?
p09 | Degrees of freedom | What is the law of equipartition of energy?
p10 | Beats | What is heard when two notes of nearly equal frequency sound together?
- | Cell division | In which phase of mitosis do chromatids separate?
p11 | Capacitors | How does a dielectric change the capacitance?
p12 | Kirchhoff's laws | Why is the sum of the currents at a junction zero?
p13 | Moving coil galvanometer | How is a galvanometer turned into an ammeter?
p14 | Transformer | How does the turns ratio set the output voltage?
p15 | Displacement current | Are the electric and magnetic fields of light in phase?
p16 | Total internal reflection | What is the critical angle?
p17 | de Broglie wavelength | What is the wavelength of a moving electron?
p18 | Bohr model | What are the energy levels of hydrogen?
p19 | Logic gates | What is the truth table of a NAND gate?
p20 | Metre bridge | How is the resistivity of a given wire found in the laboratory?
c01 | Limiting reagent | Which reactant decides how much product forms?
c02 | Aufbau principle | In what order are the orbitals filled?
c03 | Hybridisation | What is the shape of an sp³d² molecule?
c04 | Gibbs energy | When is a reaction spontaneous?
- | Supply and demand | What shifts a demand curve to the right?
c05 | Osmotic pressure | What is the van 't Hoff factor?
c06 | Le Chatelier's principle | What happens to ammonia synthesis when the pressure rises?
c07 | Galvanic cells | What does a salt bridge do?
c08 | Arrhenius equation | How does a catalyst change the activation energy?
c09 | Electronegativity | How does atomic radius change down a group?
c10 | Noble gases | Why does xenon form compounds while helium does not?
c11 | Transition metals | Why are ions such as Cu²⁺ coloured?
c12 | Crystal field theory | What is the splitting of d orbitals in an octahedral complex?
c13 | Kjeldahl's method | How is nitrogen in a compound estimated?
c14 | Isomerism | How do structural isomers differ from stereoisomers?
c15 | Benzene | Why does benzene undergo substitution rather than addition?
c16 | Chloroform | Why is chloroform stored in dark bottles?
c17 | Phenols | Why is phenol more acidic than ethanol?
c18 | Amines | Why is methylamine a stronger base than ammonia?
c19 | Carbohydrates | What is the difference between glucose and fructose?
c20 | Titration | Which indicator suits oxalic acid against KMnO₄?
- | Monsoon winds | Why does the south-west monsoon reach Kerala first?
"""

_TUNE_GATE = """
a01 | Prepositions | Choose the right preposition: she is good ___ chess.
a02 | Percentages | A price rises by 20% and then falls by 20%. What is the net change?
a03 | Syllogisms | All cats are animals. What follows?
a04 | Paper folding | What pattern appears when a punched sheet is unfolded?
g01 | Eigenvalues | What is the sum of the eigenvalues of a matrix?
g02 | Karnaugh maps | How is a Boolean function minimised?
g03 | Pipelining | What is a data hazard?
g04 | Linked lists | How is a node removed from a singly linked list in C?
g05 | Dijkstra's method | Why does it fail with negative edge weights?
g06 | Pumping lemma | How do you show that a language is not regular?
g07 | LR parsing | What is a shift-reduce conflict?
g08 | Deadlock | What are the four conditions for deadlock?
g09 | Normal forms | When is a relation in BCNF?
g10 | TCP congestion control | What is slow start?
- | Thermal power plants | What does the condenser do in a Rankine cycle?
"""

_HELD_GATE = """
a01 | Idioms | What does "to burn the midnight oil" mean?
a02 | Ratios | Two numbers are in the ratio 3:5 and their sum is 40. What are they?
a03 | Analogies | Doctor is to hospital as teacher is to what?
a04 | Mirror images | Which figure is the reflection of the one shown?
g01 | Propositional logic | When is a formula a tautology?
g02 | Flip-flops | How does a JK flip-flop toggle?
g03 | Cache memory | What is the difference between direct mapped and set associative?
g04 | Binary search trees | Which traversal gives the keys in sorted order?
g05 | Dynamic programming | What is the running time of the longest common subsequence method?
g06 | Turing machines | What does it mean for a problem to be undecidable?
- | Bending moment | Where is the bending moment greatest in a simply supported beam?
g07 | Lexical analysis | What does a scanner pass to the parser?
g08 | Page replacement | What is Belady's anomaly?
g09 | SQL joins | What does a left outer join return?
g10 | Subnetting | How many hosts fit in a /26 network?
g01 | Random variables | What is the mean of a Poisson distribution?
g02 | Two's complement | How is −5 written in 8 bits?
g03 | Direct memory access | Why does DMA free the processor during input and output?
g04 | Recursion | What is held on the stack when a C function calls itself?
g05 | Sorting | What is the worst case of quicksort?
g06 | Context-free grammars | When is a grammar ambiguous?
- | Photosynthesis | What gas do plants give off in daylight?
g07 | Code optimisation | What is common subexpression elimination?
g08 | Semaphores | How is mutual exclusion kept between two processes?
g09 | Transactions | What is a conflict serialisable schedule?
g10 | Routing | How does distance vector differ from link state?
"""

_HINDI = """
m02 | सम्मिश्र संख्याएँ | सम्मिश्र संख्या का मापांक क्या होता है?
m03 | आव्यूह का व्युत्क्रम | किसी वर्ग आव्यूह का व्युत्क्रम कब नहीं होता?
m06 | गुणोत्तर श्रेणी | अनंत गुणोत्तर श्रेणी का योग क्या है?
m08 | समाकलन | खंडशः समाकलन का सूत्र क्या है?
m12 | सदिशों का गुणन | दो सदिशों का अदिश गुणनफल शून्य कब होता है?
m13 | प्रायिकता | सप्रतिबंध प्रायिकता किसे कहते हैं?
p03 | घर्षण | स्थैतिक घर्षण गतिज घर्षण से अधिक क्यों होता है?
p05 | जड़त्व आघूर्ण | समांतर अक्ष प्रमेय क्या है?
p06 | पलायन वेग | पृथ्वी से पलायन वेग कितना होता है?
p08 | ऊष्मागतिकी का प्रथम नियम | आंतरिक ऊर्जा में परिवर्तन किसके बराबर होता है?
p10 | सरल आवर्त गति | सरल लोलक का आवर्तकाल क्या है?
- | मुगल प्रशासन | मनसबदारी व्यवस्था क्या थी?
p12 | विद्युत प्रतिरोध | ओम का नियम क्या है?
p14 | विद्युत चुंबकीय प्रेरण | लेंज का नियम क्या बताता है?
p16 | प्रकाश का अपवर्तन | क्रांतिक कोण किसे कहते हैं?
p18 | रेडियोसक्रियता | अर्ध-आयु क्या होती है?
c01 | मोल संकल्पना | एक मोल में कितने कण होते हैं?
c03 | रासायनिक आबंध | जल का अणु मुड़ा हुआ क्यों होता है?
c06 | रासायनिक साम्य | ले शातेलिए का सिद्धांत क्या है?
c08 | अभिक्रिया का वेग | प्रथम कोटि की अभिक्रिया की अर्ध-आयु किस पर निर्भर करती है?
c09 | आवर्त सारणी | आवर्त में आयनन एन्थैल्पी क्यों बढ़ती है?
c15 | एल्कीन | मार्कोनीकॉफ का नियम क्या है?
c19 | प्रोटीन | दो ऐमीनो अम्ल किस आबंध से जुड़ते हैं?
- | प्रकाश संश्लेषण | पौधे दिन में कौन सी गैस छोड़ते हैं?
"""

_TELUGU = """
m02 | సంకీర్ణ సంఖ్యలు | సంకీర్ణ సంఖ్య యొక్క మాపాంకం అంటే ఏమిటి?
m03 | మాత్రిక విలోమం | చతురస్ర మాత్రికకు విలోమం ఎప్పుడు ఉండదు?
m06 | గుణశ్రేఢి | అనంత గుణశ్రేఢి మొత్తం ఎంత?
m08 | సమాకలనం | విభాగ సమాకలన సూత్రం ఏమిటి?
m12 | సదిశల గుణకారం | రెండు సదిశల అదిశ లబ్ధం ఎప్పుడు సున్న అవుతుంది?
m13 | సంభావ్యత | షరతులతో కూడిన సంభావ్యత అంటే ఏమిటి?
p03 | ఘర్షణ | స్థైతిక ఘర్షణ గతిక ఘర్షణ కంటే ఎందుకు ఎక్కువ?
p05 | జడత్వ భ్రామకం | సమాంతర అక్షాల సిద్ధాంతం ఏమిటి?
p06 | పలాయన వేగం | భూమి నుండి పలాయన వేగం ఎంత?
p08 | ఉష్ణగతిక శాస్త్ర మొదటి నియమం | అంతర్గత శక్తిలో మార్పు దేనికి సమానం?
p10 | సరళ హరాత్మక చలనం | సరళ లోలకం ఆవర్తన కాలం ఎంత?
- | మొఘల్ పరిపాలన | మన్సబ్‌దారీ వ్యవస్థ అంటే ఏమిటి?
p12 | విద్యుత్ నిరోధం | ఓమ్ నియమం ఏమిటి?
p14 | విద్యుదయస్కాంత ప్రేరణ | లెంజ్ నియమం ఏమి చెబుతుంది?
p16 | కాంతి వక్రీభవనం | సందిగ్ధ కోణం అంటే ఏమిటి?
p18 | రేడియోధార్మికత | అర్ధాయువు అంటే ఏమిటి?
c01 | మోల్ భావన | ఒక మోల్‌లో ఎన్ని కణాలు ఉంటాయి?
c03 | రసాయన బంధం | నీటి అణువు ఎందుకు వంగి ఉంటుంది?
c06 | రసాయన సమతాస్థితి | లే చాటెలియర్ సూత్రం ఏమిటి?
c08 | చర్య వేగం | ప్రథమ క్రమాంక చర్య అర్ధాయువు దేనిపై ఆధారపడుతుంది?
c09 | ఆవర్తన పట్టిక | పీరియడ్‌లో అయనీకరణ ఎంథాల్పీ ఎందుకు పెరుగుతుంది?
c15 | ఆల్కీన్లు | మార్కోనికాఫ్ నియమం ఏమిటి?
c19 | ప్రోటీన్లు | రెండు అమైనో ఆమ్లాలను ఏ బంధం కలుపుతుంది?
- | కిరణజన్య సంయోగక్రియ | పగటిపూట మొక్కలు ఏ వాయువును విడుదల చేస్తాయి?
"""


def _files(name, syllabus, text, size=12):
    cards = _cards(text)
    return [{"name": f"{name}-{i // size + 1}", "syllabus": syllabus, "cards": cards[i:i + size]} for i in range(0, len(cards), size)]


# One file holds at most twelve cards, the number written for a short upload.
TUNE = _files("jee-tune", JEE, _TUNE_JEE) + _files("gate-tune", GATE, _TUNE_GATE)
HELD = {"English": _files("jee", JEE, _HELD_JEE) + _files("gate", GATE, _HELD_GATE), "Hindi": _files("hindi", JEE, _HINDI), "Telugu": _files("telugu", JEE, _TELUGU)}

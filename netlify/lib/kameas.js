// Quadrados mágicos planetários (Kameas), na forma tradicional de Agrippa.
// O quadrado de Saturno (3x3) é a Tabela Quadrada grátis.

const KAMEAS = {
    jupiter: {
        nome: 'Júpiter', simbolo: '♃', forca: 'prosperidade e abundância',
        quadrado: [
            [4, 14, 15, 1],
            [9, 7, 6, 12],
            [5, 11, 10, 8],
            [16, 2, 3, 13]
        ]
    },
    marte: {
        nome: 'Marte', simbolo: '♂', forca: 'proteção, coragem e corte',
        quadrado: [
            [11, 24, 7, 20, 3],
            [4, 12, 25, 8, 16],
            [17, 5, 13, 21, 9],
            [10, 18, 1, 14, 22],
            [23, 6, 19, 2, 15]
        ]
    },
    sol: {
        nome: 'Sol', simbolo: '☉', forca: 'sucesso, brilho e caminhos abertos',
        quadrado: [
            [6, 32, 3, 34, 35, 1],
            [7, 11, 27, 28, 8, 30],
            [19, 14, 16, 15, 23, 24],
            [18, 20, 22, 21, 17, 13],
            [25, 29, 10, 9, 26, 12],
            [36, 5, 33, 4, 2, 31]
        ]
    },
    venus: {
        nome: 'Vênus', simbolo: '♀', forca: 'amor, atração e beleza',
        quadrado: [
            [22, 47, 16, 41, 10, 35, 4],
            [5, 23, 48, 17, 42, 11, 29],
            [30, 6, 24, 49, 18, 36, 12],
            [13, 31, 7, 25, 43, 19, 37],
            [38, 14, 32, 1, 26, 44, 20],
            [21, 39, 8, 33, 2, 27, 45],
            [46, 15, 40, 9, 34, 3, 28]
        ]
    }
};

module.exports = { KAMEAS };

from library import find_game,scan,install
import sys
if __name__=='__main__':
    vpk=find_game()
    print('Exportiert:',install(vpk,scan(vpk),sys.argv[1] if len(sys.argv)>1 else 'hero_haze'))
